import { expect, test } from "bun:test";
import { agent, type StartAnswer } from "#app";
import {
  ADA,
  AS_SESSION,
  CHILD,
  dispatchWorld,
  GRANDCHILD,
  later,
  OTHER,
  request,
  SESSION,
} from "./dispatch-world.ts";

async function settled() {
  for (let n = 0; n < 100; n += 1) await Promise.resolve();
}
async function threeLive(w: Awaited<ReturnType<typeof dispatchWorld>>) {
  for (const n of [1, 2])
    await w.placeLive({ session: `r-a1ve0${n}`, parent: SESSION, starter: SESSION, depth: 1 });
}
test("two_launches_fired_together_in_one_chain_at_three_live_give_one_started_and_one_refused", async () => {
  const w = await dispatchWorld();
  await threeLive(w);
  const answers = await Promise.all([
    w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null)),
    w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null)),
  ]);
  expect(answers.map((a) => a.kind).sort()).toEqual(["refused", "started"]);
  expect(w.hub.starts).toHaveLength(1);
});
test("an_accept_and_a_launch_fired_together_in_one_chain_at_three_live_give_one_started_and_one_refused", async () => {
  const w = await dispatchWorld();
  const held = await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  if (held.kind !== "waiting") throw new Error("the cloud start was not held");
  await threeLive(w);
  const answers = await Promise.all([
    w.dispatch.acceptStart(ADA, "work", held.item, 0),
    w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null)),
  ]);
  expect(answers.map((a) => a.kind).sort()).toEqual(["refused", "started"]);
  expect(w.hub.starts).toHaveLength(1);
});
test("two_sessions_launches_on_two_tasks_under_one_root_are_serialised", async () => {
  const w = await dispatchWorld();
  await w.placeLive({ session: "r-k1d000", task: CHILD, parent: SESSION, depth: 1 });
  const first = later<StartAnswer>();
  w.hub.answer = () => first.promise;
  const kid = agent(null, { id: "r-k1d000", task: CHILD });
  const launches = [
    w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null)),
    w.dispatch.launch(kid, request(GRANDCHILD, "claude-code", null)),
  ];
  await settled();
  expect(w.hub.starts.map((s) => s.start.task)).toEqual([CHILD]);
  w.hub.answer = async (start) => ({ kind: "started", mode: start.mode, cloud: null });
  first.settle({ kind: "started", mode: "default", cloud: null });
  const answers = await Promise.all(launches);
  expect(answers.map((a) => a.kind)).toEqual(["started", "started"]);
  expect(w.hub.starts.map((s) => [s.start.task, s.start.depth])).toEqual([
    [CHILD, 1],
    [GRANDCHILD, 2],
  ]);
});
test("launches under two roots do_not_wait_for_each_other", async () => {
  const w = await dispatchWorld();
  const first = later<StartAnswer>();
  w.hub.answer = () => first.promise;
  const launches = [w.dispatch.launch(ADA, request(CHILD, "claude-code"))];
  await settled();
  w.hub.answer = async (start) => ({ kind: "started", mode: start.mode, cloud: null });
  launches.push(w.dispatch.launch(ADA, request(OTHER, "claude-code")));
  await settled();
  expect(w.hub.starts.map((s) => s.start.task)).toEqual([CHILD, OTHER]);
  first.settle({ kind: "started", mode: "default", cloud: null });
  expect((await Promise.all(launches)).map((a) => a.kind)).toEqual(["started", "started"]);
});
test("a_failed_launch_does_not_stop_the_next_in_its_chain", async () => {
  const w = await dispatchWorld();
  w.failWrites();
  const failing = w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null));
  const after = w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null));
  await expect(failing).rejects.toThrow("the store is gone");
  expect(await after).toMatchObject({ kind: "waiting", reason: "held" });
});
