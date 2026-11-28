import { expect, test } from "bun:test";
import { handler } from "#api";
import { person, type WorkflowStores } from "#app";
import { MemorySettings } from "../app/act-fakes.ts";
import { SESSION_COOKIE, world } from "./world.ts";

// The act rules are the only workflow store an act reads before B1.
async function served(withWorkflow = true) {
  const w = await world();
  const settings = new MemorySettings(w.options.projects.storeFor("work", person("ada")));
  const options = withWorkflow
    ? { ...w.options, workflow: { settings } as unknown as WorkflowStores }
    : w.options;
  const fetch = handler(options);
  await w.asPerson("projects");
  const call = async (r: Request) => JSON.parse(await (await fetch(r)).text());
  return {
    settings,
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
  const { settings, asAgent, asPerson } = await served();
  const relayed = (await asAgent("relay", RULES_CHANGE)).result;
  expect(relayed).toEqual({ seq: expect.any(Number), state: "open", problems: [] });
  expect(settings.writes).toEqual([]);
  expect((await asPerson("held", {})).result).toMatchObject([
    { kind: "act", act: "rules-change", by: "agent", state: "open", reversible: null },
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
