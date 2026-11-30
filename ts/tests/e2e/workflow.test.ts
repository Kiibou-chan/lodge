import { expect, test } from "bun:test";
import { ACT_HANDLERS } from "#api";
import { agent, person } from "#app";
import { rebuild } from "#store";
import { workflowServer as ready } from "./workflow-support.ts";

const TEXT = "kind: plan\nsteps:\n  - name: draft\n    acts: owner\n    moves_on: go\n";

test("an_impossible_workflow_remap_is_refused_before_it_is_held", async () => {
  const w = await ready();
  const task = (await w.call("task-new", { title: "Existing", kind: "plan" })).result;
  await w.call("workflow-adopt", { text: TEXT }, true);
  expect(await w.workflow.positions.of("work", task.id)).toMatchObject({ step: "draft" });
  const before = await w.database.db.selectFrom("events").selectAll().execute();
  const r = await w.relay("workflow-change", { text: TEXT.replace("draft", "other") });
  expect(r.result.problems).toEqual([`the map names no step for draft, which holds ${task.id}`]);
  expect(r.result.seq).toBeNull();
  expect((await w.call("held", {}, true)).result).toEqual([]);
  expect(await w.database.db.selectFrom("events").selectAll().execute()).toEqual(before);
  const valid = await w.relay("workflow-change", {
    text: TEXT.replace("draft", "other"),
    map: { draft: "other" },
  });
  expect(valid.result).toMatchObject({ state: "open", problems: [] });
  expect((await w.call("approve", { seq: valid.result.seq }, true)).status).toBe(200);
  expect(await w.workflow.positions.of("work", task.id)).toMatchObject({ step: "other" });
});

test("an_adoption_mapping_an_open_task_to_done_is_refused_before_it_is_held", async () => {
  const w = await ready();
  const task = (await w.call("task-new", { title: "Existing", kind: "plan" })).result;
  const before = await w.database.db.selectFrom("events").selectAll().execute();
  const r = await w.relay("workflow-change", {
    adopt: true,
    text: TEXT,
    map: { "": "done" },
  });
  expect(r.result.problems).toEqual(["the map sends  to done; an open task is placed at a step"]);
  expect(r.result.seq).toBeNull();
  expect((await w.call("held", {}, true)).result).toEqual([]);
  expect(await w.database.db.selectFrom("events").selectAll().execute()).toEqual(before);
  expect(await w.workflow.positions.of("work", task.id)).toBeNull();
  expect(await w.workflow.workflows.current("work", "plan")).toBeNull();
});

test("an_agents_workflow_set_waits_and_applies_on_approve", async () => {
  const w = await ready();
  expect((await w.call("workflow-adopt", {}, true)).status).toBe(200);
  const head = (await w.projects.storeFor("work", agent("reader")).trees())[0].rev;
  const r = await w.relay("workflow-change", { text: TEXT });
  expect(r.result).toMatchObject({ state: "open", problems: [] });
  expect((await w.workflow.workflows.current("work", "plan"))?.text).not.toBe(TEXT);
  expect((await w.call("approve", { seq: r.result.seq }, true)).result).toMatchObject({
    state: "approved",
  });
  expect((await w.workflow.workflows.current("work", "plan"))?.text).toBe(TEXT);
  expect((await w.call("workflow-history", { kind: "plan" })).result).toHaveLength(2);
  expect((await w.projects.storeFor("work", agent("reader")).trees())[0].rev).toBe(head);
});
test("reversing_a_repository_change_turns_its_checks_unknown", async () => {
  const w = await ready();
  const r = await w.relay("repository-change", { repository: "/synthetic/repository" });
  expect(r.result).toMatchObject({ state: "flagged", problems: [] });
  const settings = await w.workflow.settings.of("work");
  await w.options.tasks.change("work", agent("planner"), {
    change: "created",
    id: "t-000001",
    kind: "task",
    title: "A task",
    text: "",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
  });
  await w.workflow.claims.record("work", agent("builder"), {
    task: "t-000001",
    step: "build",
    entry: 1,
    item: "committed",
    kind: "commit",
    outcome: "confirmed",
    reason: "found",
    settings: settings.seq,
    withdrawn: false,
    at: "2026-10-29T09:30:00+01:00",
  });
  await w.relay("settings-change", { silentAfter: 45 });
  expect(
    (await w.call("decline", { seq: r.result.seq, reason: "Wrong clone." }, true)).status,
  ).toBe(200);
  expect((await w.workflow.claims.of("work", "t-000001"))[0]).toMatchObject({
    outcome: "unknown",
    withdrawn: true,
  });
  expect(await w.workflow.settings.of("work")).toMatchObject({ repository: null, silentAfter: 45 });
});
test("a_settings_change_naming_the_repository_is_refused", async () => {
  const w = await ready();
  const r = await w.relay("settings-change", { repository: "/synthetic/repository" });
  expect(r.result.problems.join(" ")).toContain("repository");
  expect(r.result.seq).toBeNull();
  expect(await w.workflow.settings.of("work")).toMatchObject({ repository: null, seq: 0 });
});
test("adoption_assigns_each_plan_a_branch", async () => {
  const w = await ready();
  await w.options.tasks.change("work", agent("planner"), {
    change: "created",
    id: "t-000001",
    kind: "plan",
    title: "A plan",
    text: "",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
  });
  expect((await w.call("workflow-adopt", {}, true)).status).toBe(200);
  expect((await w.options.tasks.tasks("work")).find((t) => t.id === "t-000001")).toMatchObject({
    branch: "lodge/t-000001",
  });
  expect(await w.workflow.workflows.current("work", "plan")).not.toBeNull();
  expect(await w.workflow.workflows.current("work", "task")).not.toBeNull();
});
test("a_settings_write_compares_its_read_and_answers_its_version", async () => {
  const w = await ready();
  const read = await w.workflow.settings.of("work");
  const first = await w.workflow.settings.set(
    "work",
    agent("writer"),
    { ...read, silentAfter: 40 },
    null,
    null,
    read,
  );
  expect(first).toMatchObject({ silentAfter: 40, seq: expect.any(Number) });
  await expect(
    w.workflow.settings.set(
      "work",
      agent("writer"),
      { ...read, silentAfter: 50 },
      null,
      null,
      read,
    ),
  ).rejects.toThrow("changed meanwhile");
});

test("adoption_and_settings_effects_survive_rebuild_and_a_second_apply_writes_nothing", async () => {
  const w = await ready();
  const adoption = await w.relay("workflow-change", { adopt: true });
  await w.call("approve", { seq: adoption.result.seq }, true);
  const repository = await w.relay("repository-change", { repository: "/synthetic/repository" });
  const before = (await w.call("held", {}, true)).result;
  const settings = await w.workflow.settings.of("work");
  const flows = await w.workflow.workflows.history("work", "plan");
  await rebuild(w.database);
  expect((await w.call("held", {}, true)).result).toEqual(before);
  expect(await w.workflow.settings.of("work")).toEqual(settings);
  expect(await w.workflow.workflows.history("work", "plan")).toEqual(flows);
  expect((await w.call("approve", { seq: adoption.result.seq }, true)).status).toBe(404);
  expect(
    (await w.call("decline", { seq: repository.result.seq, reason: "Wrong." }, true)).status,
  ).toBe(200);
});
test("workflow_set_needs_adoption_and_start_rules_change_changes_only_start", async () => {
  const w = await ready();
  expect((await w.relay("workflow-change", { text: TEXT })).result.problems).toContain(
    "adopt a workflow first: lodge workflow adopt",
  );
  await w.call("workflow-adopt", { text: TEXT }, true);
  expect(
    (await w.relay("start-rules-change", { text: TEXT.replace("draft", "other") })).result.problems,
  ).toContain("start-rules-change changes only start");
  const r = await w.relay("start-rules-change", {
    text: `${TEXT}start:\n  may_start: {planner: [builder]}\n  max_depth: 1\n  max_live: 2\n`,
  });
  expect(r.result).toMatchObject({ state: "open", problems: [] });
  await w.call("approve", { seq: r.result.seq }, true);
  expect((await w.workflow.workflows.current("work", "plan"))?.workflow.start.maxDepth).toBe(1);
});
test("a_repository_reversal_refuses_a_later_change_to_the_field_it_set", async () => {
  const w = await ready();
  const a = await w.relay("repository-change", { repository: "/synthetic/first" });
  await w.relay("repository-change", { repository: "/synthetic/second" });
  const reversed = await w.call("decline", { seq: a.result.seq, reason: "Wrong." }, true);
  expect(reversed.status).toBe(400);
  expect(await w.workflow.settings.of("work")).toMatchObject({ repository: "/synthetic/second" });
});

test("a_repeated_adoption_apply_answers_already", async () => {
  const w = await ready();
  const payload = { adopt: true };
  const r = await w.relay("workflow-change", payload);
  await w.call("approve", { seq: r.result.seq }, true);
  const make = ACT_HANDLERS["workflow-change"];
  if (!make) throw new Error("no workflow handler");
  expect(
    await make(w.workflow, { ...w.options, workflow: w.workflow }).apply(
      "work",
      person("ada"),
      payload,
      {
        seq: r.result.seq,
        event: "act-approved",
        from: "open",
        by: "person",
      },
    ),
  ).toBe("already");
});
