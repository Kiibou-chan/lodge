import { expect, test } from "bun:test";
import { MAX_LIVE_PER_ROOT, MAX_TOTAL_PER_ROOT, person, type StartsSetting } from "#app";
import {
  CHILD,
  GRANDCHILD,
  OTHER,
  placement,
  ROOT,
  SESSION,
  start,
  task,
  world,
} from "./start-world.ts";

const inChain = (n: number, prefix: string) =>
  placement({ session: `${prefix}${n}`, task: CHILD, parent: SESSION, starter: SESSION, depth: 1 });
test("the_fifth_live_start_in_one_chain_is_refused", async () => {
  const w = await world();
  for (let n = 1; n < MAX_LIVE_PER_ROOT; n += 1)
    await w.placements.place("work", inChain(n, "r-live0"));
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toEqual({
    kind: "refused",
    why: `the chain started by ${SESSION} already has ${MAX_LIVE_PER_ROOT} live sessions; stop one first`,
  });
  w.placements.ended.add("r-live01");
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({ kind: "allowed" });
});
test("the_eleventh_start_in_one_chain_is_refused_ended_ones_counted", async () => {
  const w = await world();
  for (let n = 1; n < MAX_TOTAL_PER_ROOT; n += 1) {
    await w.placements.place("work", inChain(n, "r-done0"));
    w.placements.ended.add(`r-done0${n}`);
  }
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toEqual({
    kind: "refused",
    why: `${MAX_TOTAL_PER_ROOT} sessions were already started in the chain started by ${SESSION}`,
  });
});
test("older_chains_on_the_same_task_do_not_count_against_a_new_one", async () => {
  const w = await world();
  for (let n = 1; n < MAX_TOTAL_PER_ROOT; n += 1)
    await w.placements.place("work", placement({ session: `r-old00${n}` }));
  for (let n = 1; n < MAX_LIVE_PER_ROOT; n += 1)
    await w.placements.place(
      "work",
      placement({ session: `r-oldc0${n}`, parent: "r-old001", starter: "r-old001", depth: 1 }),
    );
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({
    kind: "allowed",
    hold: false,
  });
});
test("the_persons_start_is_outside_the_limits", async () => {
  const w = await world();
  for (let n = 1; n < MAX_TOTAL_PER_ROOT; n += 1)
    await w.placements.place("work", inChain(n, "r-many0"));
  expect(await start(w, task(ROOT, null), "claude-code", person("ada"))).toMatchObject({
    kind: "allowed",
    hold: false,
  });
});
test("another_member_launching_on_the_assignees_machine_is_held", async () => {
  const w = await world();
  expect(await start(w, task(OTHER, null), "claude-code", person("bo"))).toMatchObject({
    kind: "allowed",
    starter: "person",
    machine: "m-laptop",
    flag: false,
    hold: true,
  });
  expect(await start(w, task(OTHER, null), "claude-code", person("ada"))).toMatchObject({
    hold: false,
  });
});
test("the_persons_start_on_an_unassigned_task_has_no_machine_and_is_held", async () => {
  const w = await world();
  expect(await start(w, task(OTHER, null, null), "claude-code", person("ada"))).toMatchObject({
    kind: "allowed",
    machine: null,
    mode: "",
    hold: true,
  });
});
test("a_child_of_its_task_the_session_did_not_create_is_refused", async () => {
  const w = await world();
  expect(await start(w, task("k-byher0", ROOT), "claude-code")).toEqual({
    kind: "refused",
    why: `session ${SESSION} starts sessions only on ${ROOT} and the tasks it created under it`,
  });
  expect(await start(w, task(GRANDCHILD, ROOT), "claude-code")).toMatchObject({
    kind: "refused",
  });
});
test("a_cloud_session_starting_cloud_is_held", async () => {
  const w = await world({ kind: "cloud", mode: "", cloud: "session_abc" });
  expect(await start(w, task(CHILD, ROOT), "cloud")).toMatchObject({
    kind: "allowed",
    machine: "m-laptop",
    mode: "",
    hold: true,
  });
});
test("an_unknown_starts_setting_holds", async () => {
  const w = await world();
  await w.starts.set("work", "sometimes" as StartsSetting, person("ada"));
  expect(await start(w, task(CHILD, ROOT), "claude-code")).toMatchObject({ hold: true });
});
