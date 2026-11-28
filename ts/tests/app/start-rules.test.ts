import { expect, test } from "bun:test";
import { agent, person, type StartVerdict } from "#app";
import {
  CHILD,
  GRANDCHILD,
  LAPTOP,
  machine,
  OTHER,
  placement,
  ROOT,
  SESSION,
  start,
  task,
  world,
} from "./start-world.ts";

test("the_person_starts_any_kind_at_once_at_depth_0_rooted_at_the_task", async () => {
  const w = await world();
  for (const kind of ["claude-code", "codex", "cloud"] as const) {
    const expected: StartVerdict = {
      kind: "allowed",
      starter: "person",
      parent: null,
      root: OTHER,
      depth: 0,
      machine: "m-laptop",
      mode: LAPTOP.agents[kind] ?? "",
      flag: false,
      hold: false,
    };
    expect(await start(w, task(OTHER, null), kind, person("ada"))).toEqual(expected);
  }
});
test("no_online_runner_of_the_assignee_gives_no_machine", async () => {
  const w = await world();
  w.goOnline([{ ...machine("m-other0", { "claude-code": "default" }), person: "bo" }]);
  expect(await start(w, task(OTHER, null), "claude-code", person("ada"))).toMatchObject({
    kind: "allowed",
    machine: null,
    mode: "",
  });
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    kind: "allowed",
    machine: null,
    mode: "",
    hold: true,
  });
});
test("a_session_starts_its_own_kind_in_its_mode_on_its_machine_at_once_and_flagged", async () => {
  const w = await world();
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toEqual({
    kind: "allowed",
    starter: SESSION,
    parent: SESSION,
    root: ROOT,
    depth: 1,
    machine: "m-laptop",
    mode: "default",
    flag: true,
    hold: false,
  });
  expect(await start(w, task(ROOT, null), "claude-code")).toMatchObject({ hold: false });
});
test("a_wider_target_mode_another_kind_or_cloud_is_held", async () => {
  const w = await world();
  w.goOnline([
    machine("m-laptop", { "claude-code": "acceptEdits", codex: "read-only", cloud: "" }),
  ]);
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    kind: "allowed",
    mode: "acceptEdits",
    flag: true,
    hold: true,
  });
  w.goOnline([LAPTOP]);
  expect(await start(w, task(CHILD, ROOT), "cloud")).toMatchObject({ hold: true, mode: "" });
  expect(await start(w, task(CHILD, ROOT), "codex")).toMatchObject({ hold: true });
});
test("a_narrower_target_mode_of_the_same_kind_acts_at_once", async () => {
  const w = await world({ mode: "acceptEdits" });
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    mode: "default",
    hold: false,
  });
});
test("a_read_only_codex_session_starting_claude_code_is_held", async () => {
  const w = await world({ kind: "codex", mode: "read-only" });
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    kind: "allowed",
    hold: true,
  });
});
test("the_project_setting_held_holds_a_same_kind_start", async () => {
  const w = await world();
  await w.starts.set("work", "held", person("ada"));
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    flag: true,
    hold: true,
  });
});
test("only_another_machine_online_is_held_and_with_both_the_own_machine_acts_at_once", async () => {
  const w = await world();
  const desk = machine("m-desk00", { "claude-code": "default" });
  w.goOnline([desk]);
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    machine: "m-desk00",
    hold: true,
  });
  w.goOnline([desk, LAPTOP]);
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    machine: "m-laptop",
    hold: false,
  });
});
test("the_own_machine_without_the_kind_is_passed_over", async () => {
  const w = await world();
  const desk = machine("m-desk00", { codex: "read-only" });
  w.goOnline([machine("m-laptop", { "claude-code": "default" }), desk]);
  expect(await start(w, task(CHILD, ROOT), "codex")).toMatchObject({
    machine: "m-desk00",
    hold: true,
  });
});
test("a_mode_without_a_rank_on_either_side_is_held", async () => {
  const own = await world({ mode: "bypassPermissions" });
  expect(await start(own, task(CHILD, ROOT), "claude-code")).toMatchObject({ hold: true });
  const target = await world();
  target.goOnline([machine("m-laptop", { "claude-code": "plan" })]);
  expect(await start(target, task(CHILD, ROOT), "claude-code")).toMatchObject({
    mode: "plan",
    hold: true,
  });
});
test("a_session_on_another_task_on_its_parent_or_at_depth_2_is_refused", async () => {
  const w = await world();
  expect(await start(w, task(OTHER, null), "claude-code")).toMatchObject({ kind: "refused" });
  expect(await start(w, task(GRANDCHILD, CHILD), "claude-code")).toMatchObject({
    kind: "refused",
  });
  const child = agent("builder", { id: "r-k1d000", task: CHILD });
  await w.placements.place(
    "work",
    placement({ session: "r-k1d000", task: CHILD, parent: SESSION, starter: SESSION, depth: 1 }),
  );
  expect(await start(w, task(ROOT, null), "claude-code", child)).toMatchObject({
    kind: "refused",
  });
  expect(await start(w, task(GRANDCHILD, CHILD), "claude-code", child)).toMatchObject({
    kind: "allowed",
    depth: 2,
    parent: "r-k1d000",
    root: ROOT,
  });
  const grand = agent("builder", { id: "r-grand0", task: GRANDCHILD });
  await w.placements.place(
    "work",
    placement({ session: "r-grand0", task: GRANDCHILD, parent: "r-k1d000", depth: 2 }),
  );
  expect(await start(w, task(GRANDCHILD, CHILD), "claude-code", grand)).toEqual({
    kind: "refused",
    why: "a session at depth 2 starts no further sessions",
  });
});
test("an_ended_sessions_placement_cannot_start", async () => {
  const w = await world();
  w.placements.ended.add(SESSION);
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toEqual({
    kind: "refused",
    why: `session ${SESSION} is not a live session lodge started`,
  });
});
test("a_project_token_a_session_lodge_did_not_start_and_an_agent_without_a_session_are_refused", async () => {
  const w = await world();
  expect(await start(w, task(ROOT, null), "claude-code", agent("coordinator"))).toEqual({
    kind: "refused",
    why: "a project token starts no session",
  });
  const byHand = agent("builder", { id: "r-hand00", task: ROOT });
  expect(await start(w, task(ROOT, null), "claude-code", byHand)).toMatchObject({
    kind: "refused",
  });
});
test("a_session_token_whose_task_is_not_its_placements_is_refused", async () => {
  const w = await world();
  const stray = agent("builder", { id: SESSION, task: OTHER });
  expect(await start(w, task(OTHER, null), "claude-code", stray)).toMatchObject({
    kind: "refused",
  });
});
