import { expect, test } from "bun:test";
import { handler } from "#api";
import { type ActHandlers, person } from "#app";
import { SqliteClaims, SqlitePositions, SqliteWorkflows } from "#store";
import { MemorySettings, MovingHandler } from "../app/act-fakes.ts";
import { SESSION_COOKIE, world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;

// Act rules and workflow reads share the in-memory project's stores.
async function served(withWorkflow = true, acts: (w: World) => ActHandlers = () => ({})) {
  const w = await world();
  const settings = new MemorySettings(w.options.projects.storeFor("work", person("ada")));
  const options = withWorkflow
    ? {
        ...w.options,
        workflow: {
          settings,
          workflows: new SqliteWorkflows(w.database, w.options.clock),
          positions: new SqlitePositions(w.database, w.options.clock),
          claims: new SqliteClaims(w.database, w.options.clock),
        },
        acts: acts(w),
      }
    : w.options;
  const fetch = handler(options);
  await w.asPerson("projects");
  const call = async (r: Request) => JSON.parse(await (await fetch(r)).text());
  return {
    settings,
    issued: w.issued,
    asAgent: (operation: string, b: Record<string, unknown>) =>
      call(w.request(operation, { project: "work", ...b })),
    asPerson: (operation: string, b: Record<string, unknown>) => {
      const r = w.request(operation, { project: "work", ...b }, null);
      r.headers.set("Cookie", SESSION_COOKIE);
      r.headers.set("Origin", "https://lodge.test");
      return call(r);
    },
  };
}
const RULES_CHANGE = {
  act: "rules-change",
  person: "ada",
  task: null,
  words: "Hold every go for now.",
  where: "chat",
  when: null,
  payload: { rules: { go: "hold" } },
};

test("a_relayed_rules_change_waits_until_she_approves_it", async () => {
  const { settings, issued, asAgent, asPerson } = await served();
  const relayed = (await asAgent("relay", RULES_CHANGE)).result;
  expect(relayed).toEqual({ seq: expect.any(Number), state: "open", problems: [] });
  expect(settings.writes).toEqual([]);
  expect((await asPerson("held", {})).result).toMatchObject([
    {
      kind: "act",
      act: "rules-change",
      by: `agent (token ${issued.token.id})`,
      state: "open",
      reversible: null,
    },
  ]);
  expect((await asPerson("approve", { seq: relayed.seq })).result).toEqual({
    kind: "act",
    seq: relayed.seq,
    state: "approved",
  });
  expect(settings.rules).toEqual({ go: "hold" });
  expect(settings.writes.map(([writer]) => writer)).toEqual([person("ada")]);
});
test("rules_set_never_stores_at_once_for_a_kind_always_held", async () => {
  const { settings, asAgent, asPerson } = await served();
  expect(await asPerson("rules-set", { rules: { "workflow-change": "at-once" } })).toEqual({
    error: {
      kind: "usage",
      message: "workflow-change is always held; it cannot be set at-once; nothing was written",
    },
  });
  expect((await asPerson("rules-set", { rules: { go: "at-once" } })).result).toEqual({
    go: "at-once",
  });
  expect((await asAgent("rules-set", { rules: { go: "hold" } })).error).toEqual({
    kind: "forbidden",
    message: "only the signed-in person may rules-set",
  });
  expect(settings.rules).toEqual({ go: "at-once" });
});
test("held_counts_answer_per_kind_of_act", async () => {
  const { asAgent } = await served();
  await asAgent("relay", RULES_CHANGE);
  expect((await asAgent("held-counts", {})).result).toEqual([
    {
      act: "rules-change",
      waiting: 1,
      settled: 0,
      waitedMinutes: 0,
      flagged: 0,
      confirmed: 0,
      reversed: 0,
      minutesToConfirm: 0,
    },
  ]);
});
test("a_relay_with_no_workflow_stores_is_handled_by_nothing", async () => {
  const { asAgent } = await served(false);
  expect((await asAgent("relay", RULES_CHANGE)).result).toEqual({
    seq: null,
    state: null,
    problems: ["nothing handles this act yet"],
  });
});
let go: MovingHandler;
const moving = (w: World) => {
  go = new MovingHandler(() => w.options.projects.storeFor("work", person("ada")));
  return { go };
};
test("an_act_relayed_at_once_is_reversed_by_her_decline", async () => {
  const { issued, asAgent, asPerson } = await served(true, moving);
  const task = (await asAgent("task-new", { title: "Build the page" })).result.id;
  const relayed = (
    await asAgent("relay", { ...RULES_CHANGE, act: "go", task, payload: { to: "review" } })
  ).result;
  expect(relayed).toEqual({
    seq: expect.any(Number),
    state: "flagged",
    problems: [],
    settled: "stay",
  });
  expect(go.position).toBe("review");
  expect((await asPerson("held", {})).result).toMatchObject([
    { act: "go", by: `agent (token ${issued.token.id})`, state: "flagged", reversible: null },
  ]);
  expect(await asPerson("decline", { seq: relayed.seq, reason: "Not yet." })).toEqual({
    result: null,
  });
  expect(go.position).toBe("build");
  expect(go.reversed).toEqual([[person("ada"), "Not yet."]]);
  expect((await asPerson("held", {})).result).toEqual([]);
});
test("relay_refuses_a_person_who_is_not_a_member", async () => {
  const { asAgent } = await served();
  expect((await asAgent("relay", { ...RULES_CHANGE, person: "bo" })).result.problems).toEqual([
    "bo is not a member of project work",
  ]);
});
test("rules_set_refuses_an_unknown_field_and_a_server_without_rules", async () => {
  const { asPerson } = await served();
  expect((await asPerson("rules-set", { rules: { go: "hold" }, also: 1 })).error.kind).toBe(
    "usage",
  );
  const bare = await served(false);
  expect(await bare.asPerson("rules-set", { rules: { go: "hold" } })).toEqual({
    error: { kind: "usage", message: "this server keeps no act rules; nothing was written" },
  });
});
test("a_handler_whose_scope_disagrees_with_its_kind_is_refused", async () => {
  const { asAgent } = await served(true, (w) => ({
    "rules-change": new MovingHandler(() => w.options.projects.storeFor("work", person("ada"))),
  }));
  expect((await asAgent("relay", RULES_CHANGE)).error).toEqual({
    kind: "internal",
    message: expect.any(String),
  });
});
