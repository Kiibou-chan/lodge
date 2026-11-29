import { expect, test } from "bun:test";
import { ACT_HANDLERS, handler } from "#api";
import { agent, coreSettings, type WorkflowStores } from "#app";
import { type ActKind, FIXED_HOLD } from "#core";
import { SqliteClaims, SqlitePositions, SqliteSettings, SqliteWorkflows } from "#store";
import { SESSION_COOKIE, world } from "./world.ts";

// A payload each registered kind that may act at once applies; a new handler adds its own here.
const AT_ONCE: Partial<Readonly<Record<ActKind, unknown>>> = {
  "repository-change": { repository: "/synthetic/repository" },
  "settings-change": { silentAfter: 45 },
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
    const relayed = await call(
      w.request("relay", {
        project: "work",
        act: kind,
        person: "ada",
        task: null,
        words: "Do it now.",
        where: "chat",
        when: null,
        payload: AT_ONCE[kind],
      }),
    );
    expect(relayed.result).toMatchObject({ state: "flagged", problems: [] });
    const held = await w.options.lodgeFor("work", coreSettings({}), agent("reader")).held();
    const row = held.find((row) => row.seq === relayed.result.seq);
    expect(row?.kind === "act" ? row.effect : undefined).toBeDefined();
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
