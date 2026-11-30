import { expect, test } from "bun:test";
import { ACT_HANDLERS, handler } from "#api";
import { person, type WorkflowStores } from "#app";
import { type ActKind, FIXED_HOLD } from "#core";
import { SqliteClaims, SqlitePositions, SqliteSettings, SqliteWorkflows } from "#store";
import { created, moveOf, workflowOf } from "../store/workflow-support.ts";
import { SESSION_COOKIE, world } from "./world.ts";

// A payload each registered kind that may act at once applies; a new handler adds its own here.
const AT_ONCE: Partial<Readonly<Record<ActKind, unknown>>> = {
  "repository-change": { repository: "/synthetic/repository" },
  "settings-change": { silentAfter: 45 },
  message: { ref: "k-mves00", raises: "question" },
  go: { task: "k-mves00" },
  "send-back": { task: "k-mves00", target: "work", reason: "Fix it" },
  reopen: { task: "k-mves00", target: "work", reason: "Fix it" },
};

test("every_act_that_may_apply_at_once_keeps_its_effect_on_its_row", async () => {
  const kinds = (Object.keys(ACT_HANDLERS) as ActKind[]).filter((kind) => !FIXED_HOLD.has(kind));
  expect(kinds.sort()).toEqual((Object.keys(AT_ONCE) as ActKind[]).sort());
  const w = await world();
  const clock = w.clock;
  const workflow: WorkflowStores = {
    workflows: new SqliteWorkflows(w.database, clock),
    positions: new SqlitePositions(w.database, clock),
    claims: new SqliteClaims(w.database, clock),
    settings: new SqliteSettings(w.database, clock),
  };
  await w.options.tasks.change("work", person("ada"), created("k-mves00"));
  await workflow.workflows.set(
    "work",
    person("ada"),
    "flow",
    workflowOf("task", ["work", "sign"]),
    {},
    null,
  );
  const fetch = handler({ ...w.options, workflow });
  await w.asPerson("projects");
  const call = async (r: Request) => JSON.parse(await (await fetch(r)).text());
  const asPerson = (operation: string, body: Record<string, unknown>) => {
    const r = w.request(operation, { project: "work", ...body }, null);
    r.headers.set("Cookie", SESSION_COOKIE);
    r.headers.set("Origin", "https://lodge.test");
    return call(r);
  };
  const rules = Object.fromEntries(kinds.map((kind) => [kind, "at-once"]));
  if (kinds.length > 0) expect(await asPerson("rules-set", { rules })).toEqual({ result: rules });
  for (const kind of kinds) {
    const from = (await workflow.positions.of("work", "k-mves00"))?.step ?? "work";
    const to = kind === "reopen" ? "done" : "work";
    if (from !== to)
      await workflow.positions.move(
        "work",
        person("ada"),
        moveOf("k-mves00", from, to),
        to === "done"
          ? { change: "done", id: "k-mves00" }
          : from === "done"
            ? { change: "reopened", id: "k-mves00", reason: "Again", where: "test", when: null }
            : null,
        null,
      );
    const relayed = await call(
      w.request("relay", {
        project: "work",
        act: kind,
        person: "ada",
        task: ["go", "send-back", "reopen", "message"].includes(kind) ? "k-mves00" : null,
        words: "Do it now.",
        where: "chat",
        when: null,
        payload: AT_ONCE[kind],
      }),
    );
    expect(relayed.result).toMatchObject({ state: "flagged", problems: [] });
    const held = await w.projects.storeFor("work", person("ada")).held();
    expect(held.find((row) => row.seq === relayed.result.seq)?.effect).toBeDefined();
  }
});
test("a_relayed_rules_change_against_the_real_settings_store_applies_on_her_approval", async () => {
  const w = await world();
  const clock = w.clock;
  const settings = new SqliteSettings(w.database, clock);
  const workflow = {
    workflows: new SqliteWorkflows(w.database, clock),
    positions: new SqlitePositions(w.database, clock),
    claims: new SqliteClaims(w.database, clock),
    settings,
  };
  const fetch = handler({ ...w.options, workflow });
  await w.asPerson("projects");
  const call = async (r: Request) => JSON.parse(await (await fetch(r)).text());
  const relayed = await call(
    w.request("relay", {
      project: "work",
      act: "rules-change",
      person: "ada",
      task: null,
      words: "Hold every go.",
      where: "chat",
      when: null,
      payload: { rules: { go: "hold" } },
    }),
  );
  expect(relayed.result).toMatchObject({ state: "open", problems: [] });
  const r = w.request("approve", { project: "work", seq: relayed.result.seq }, null);
  r.headers.set("Cookie", SESSION_COOKIE);
  r.headers.set("Origin", "https://lodge.test");
  expect((await call(r)).result).toMatchObject({ state: "approved" });
  expect(await settings.acts("work")).toEqual({ go: "hold" });
});
