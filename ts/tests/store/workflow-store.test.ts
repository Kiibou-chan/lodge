import { expect, test } from "bun:test";
import { agent, Forbidden, LodgeError, person } from "#app";
import type { ClaimCheck } from "#core";
import { rebuild } from "#store";
import { events } from "./support.ts";
import {
  adopted,
  created,
  heldAct,
  heldState,
  moveOf,
  stamp,
  workflowOf,
} from "./workflow-support.ts";

const AUTHOR = person("author");
function settingsOf(repository: string | null, silentAfter = 30) {
  return { repository, remote: "origin", base: "main", silentAfter };
}
function check(settings: number, item: string): Omit<ClaimCheck, "seq"> {
  return {
    task: "k-task00",
    step: "build",
    entry: 1,
    item,
    kind: "commit",
    outcome: "confirmed",
    reason: "on the branch",
    settings,
    withdrawn: false,
    at: "",
  };
}

test("setacts_refuses_at_once_for_fixed_hold", async () => {
  const context = await adopted();
  for (const kind of ["workflow-change", "start-rules-change", "rules-change"] as const)
    await expect(
      context.settings.setActs("storage", AUTHOR, {}, { [kind]: "at-once" }, null),
    ).rejects.toThrow(Forbidden);
  await expect(
    context.settings.setActs("storage", AUTHOR, {}, { "no-kind": "hold" } as never, null),
  ).rejects.toThrow("no act kind named no-kind");
  expect(await context.settings.acts("storage")).toEqual({});
  const rules = { go: "hold", "workflow-change": "hold" } as const;
  expect(await context.settings.setActs("storage", AUTHOR, {}, rules, null)).toEqual(rules);
  expect(await context.settings.acts("storage")).toEqual(rules);
});
test("settings_read_their_defaults_until_set_and_keep_the_act_rules", async () => {
  const context = await adopted();
  expect(await context.settings.of("storage")).toEqual({ ...settingsOf(null), seq: 0 });
  await context.settings.setActs("storage", AUTHOR, {}, { go: "hold" }, null);
  await context.settings.set("storage", AUTHOR, settingsOf("/srv/a", 60), null, null);
  const seq = (await events(context.database)).at(-1)?.seq ?? 0;
  expect(await context.settings.of("storage")).toEqual({ ...settingsOf("/srv/a", 60), seq });
  expect(await context.settings.acts("storage")).toEqual({ go: "hold" });
});
test("a_repository_withdrawal_reaches_later_versions_with_the_same_repository", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const version = async (repository: string, silentAfter = 30) => {
    await context.settings.set("storage", AUTHOR, settingsOf(repository, silentAfter), null, null);
    return (await context.settings.of("storage")).seq;
  };
  const record = (settings: number, item: string) =>
    context.claims.record("storage", AUTHOR, check(settings, item));
  const first = await version("/srv/a");
  await record(first, "under a");
  const changed = await version("/srv/b");
  await record(changed, "under b");
  const silent = await version("/srv/b", 45);
  await record(silent, "under b later");
  const other = await version("/srv/c");
  await record(other, "under c");
  await context.settings.set("storage", AUTHOR, settingsOf("/srv/a"), changed, null);
  const checks = await context.claims.of("storage", "k-task00");
  expect(checks.map((c) => [c.item, c.withdrawn, c.outcome])).toEqual([
    ["under a", false, "confirmed"],
    ["under b", true, "unknown"],
    ["under b later", true, "unknown"],
    ["under c", false, "confirmed"],
  ]);
  expect(checks[1]?.reason).toBe("checked against a reversed setting");
  await expect(
    context.settings.set("storage", AUTHOR, settingsOf("/srv/a"), 99_999, null),
  ).rejects.toThrow("no settings version 99999");
});
test("late_claims_keep_unreversed_versions_and_withdraw_reversed_versions_after_rebuild", async () => {
  const w = await adopted();
  await w.create(created("k-task00"));
  await w.settings.set("storage", AUTHOR, settingsOf("/synthetic/a"), null, null);
  const first = (await w.settings.of("storage")).seq;
  await w.settings.set("storage", AUTHOR, settingsOf("/synthetic/b"), null, null);
  const reversed = (await w.settings.of("storage")).seq;
  await w.settings.set("storage", AUTHOR, settingsOf("/synthetic/b", 45), null, null);
  const later = (await w.settings.of("storage")).seq;
  await w.settings.set("storage", AUTHOR, settingsOf("/synthetic/a"), reversed, null);
  await w.settings.set("storage", AUTHOR, settingsOf("/synthetic/b"), null, null);
  const fresh = (await w.settings.of("storage")).seq;
  const record = (version: number) => w.claims.record("storage", AUTHOR, check(version, "late"));
  for (const replay of [false, true]) {
    if (replay) await rebuild(w.database);
    const checks = await Promise.all([0, first, reversed, later, fresh].map(record));
    expect(checks.map((c) => [c.settings, c.withdrawn, c.outcome])).toEqual([
      [0, false, "confirmed"],
      [first, false, "confirmed"],
      [reversed, true, "unknown"],
      [later, true, "unknown"],
      [fresh, false, "confirmed"],
    ]);
    const before = await w.claims.of("storage", "k-task00");
    await rebuild(w.database);
    expect(await w.claims.of("storage", "k-task00")).toEqual(before);
  }
});
test("a_stamped_settings_write_happens_once", async () => {
  const context = await adopted();
  const seq = await heldAct(context);
  const applied = stamp(seq, "act-applied", "open");
  const builder = agent("builder");
  expect(
    await context.settings.set("storage", builder, settingsOf("/srv/a"), null, applied),
  ).toEqual({ ...settingsOf("/srv/a"), seq: expect.any(Number) });
  expect(await heldState(context, seq)).toBe("flagged");
  expect(await context.settings.set("storage", builder, settingsOf("/srv/b"), null, applied)).toBe(
    "already",
  );
  expect((await context.settings.of("storage")).repository).toBe("/srv/a");
});
test("adoption_places_open_tasks_by_the_map_and_done_tasks_at_done", async () => {
  const context = await adopted();
  const plans = ["k-plan00", "k-plan01", "k-plan02"] as const;
  for (const id of plans) await context.create(created(id, "plan"));
  await context.tasks.change("storage", AUTHOR, {
    change: "step",
    id: "k-plan01",
    step: "drafting",
  });
  await context.tasks.change("storage", AUTHOR, { change: "done", id: "k-plan02" });
  const plan = workflowOf("plan", ["mock", "plan", "build"]);
  await expect(
    context.workflows.set("storage", AUTHOR, "text", plan, { drafting: "nowhere" }, null),
  ).rejects.toThrow("the map sends drafting to nowhere, which is no step");
  expect(await context.workflows.current("storage", "plan")).toBeNull();
  await context.workflows.set("storage", AUTHOR, "text", plan, { drafting: "plan" }, null);
  const at = await Promise.all(plans.map((id) => context.positions.of("storage", id)));
  expect(at.map((p) => p?.step)).toEqual(["mock", "plan", "done"]);
  const [, placed] = await context.positions.moves("storage", "k-plan01");
  expect(placed).toBeUndefined();
  expect((await context.positions.moves("storage", "k-plan01"))[0]).toMatchObject({
    from: null,
    to: "plan",
    by: "author",
    skipped: ["mock"],
  });
  const branches = (await context.tasks.tasks("storage")).map((t) => t.branch);
  expect(branches).toEqual(plans.map((id) => `lodge/${id}`));
});
test("a_change_moves_tasks_at_removed_steps_by_the_map_and_refuses_a_missing_entry", async () => {
  const context = await adopted(["build", "review", "fix"]);
  await context.create(created("k-task00"));
  await context.create(created("k-task01"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task01", "build", "review"),
    null,
    null,
  );
  const next = workflowOf("task", ["draft", "check", "review"]);
  await expect(context.workflows.set("storage", AUTHOR, "v2", next, {}, null)).rejects.toThrow(
    "the map names no step for build, which holds k-task00",
  );
  const stored = await context.workflows.set(
    "storage",
    AUTHOR,
    "v2",
    next,
    { build: "check" },
    null,
  );
  expect(stored).toMatchObject({ project: "storage", text: "v2", by: "author", workflow: next });
  expect((await context.workflows.history("storage", "task")).map((w) => w.text)).toEqual([
    "text",
    "v2",
  ]);
  expect(await context.positions.of("storage", "k-task00")).toMatchObject({
    step: "check",
    entry: 1,
    entries: { build: 1, check: 1 },
  });
  expect((await context.positions.moves("storage", "k-task00")).at(-1)).toMatchObject({
    from: "build",
    to: "check",
    skipped: ["draft"],
  });
  expect(await context.positions.of("storage", "k-task01")).toMatchObject({ step: "review" });
  await context.workflows.set(
    "storage",
    AUTHOR,
    "v3",
    workflowOf("task", ["review"]),
    {
      check: "done",
    },
    null,
  );
  expect((await context.tasks.tasks("storage"))[0]?.state).toBe("done");
});
test("rebuild_gives_the_same_rows", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const seq = await heldAct(context);
  await context.positions.move(
    "storage",
    agent("builder"),
    { ...moveOf("k-task00", "build", "review"), relayed: seq },
    null,
    stamp(seq, "act-applied", "open"),
  );
  const [, move] = await context.positions.moves("storage", "k-task00");
  await context.positions.move("storage", AUTHOR, moveOf("k-task00", "review", "fix"), null, null);
  await context.settings.set("storage", AUTHOR, settingsOf("/srv/a"), null, null);
  const version = (await context.settings.of("storage")).seq;
  await context.claims.record("storage", AUTHOR, check(version, "committed"));
  await context.settings.set("storage", AUTHOR, settingsOf("/srv/b"), version, null);
  await context.settings.setActs("storage", AUTHOR, {}, { go: "hold" }, null);
  const last = (await context.positions.moves("storage", "k-task00")).at(-1);
  await context.positions.restore("storage", AUTHOR, last?.seq ?? 0, "wrong", null);
  await context.workflows.set(
    "storage",
    AUTHOR,
    "v2",
    workflowOf("task", ["build", "review", "fix", "merge"]),
    {},
    null,
  );
  expect(move?.seq).toBeLessThan(last?.seq ?? 0);
  const tables = [
    "workflows",
    "step_positions",
    "claim_checks",
    "process_settings",
    "held",
  ] as const;
  const rows = () =>
    Promise.all(tables.map((t) => context.database.db.selectFrom(t).selectAll().execute()));
  const before = await rows();
  expect(before.map((r) => r.length)).toEqual([2, 1, 1, 1, 1]);
  await rebuild(context.database);
  expect(await rows()).toEqual(before);
});
test("a_workflow_needs_a_step_and_an_unknown_project_is_not_found", async () => {
  const context = await adopted();
  await expect(
    context.workflows.set("storage", AUTHOR, "", { ...workflowOf("plan", []) }, {}, null),
  ).rejects.toThrow(LodgeError);
  await expect(
    context.workflows.set("nowhere", AUTHOR, "", workflowOf("plan", ["a"]), {}, null),
  ).rejects.toThrow("no project named nowhere");
});
