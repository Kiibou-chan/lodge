import { expect, test } from "bun:test";
import type { StartAnswer } from "#app";
import type { Start } from "#core";
import { flush, M1, M2, machine, S1, S2, START, world } from "./hub-world.ts";
import { result, runnerWorld } from "./runner-world.ts";

type Started = { kind: "started"; session: string };
// Whether promise settles within a few turns of the event loop, no timer advanced.
async function settles(promise: Promise<unknown>): Promise<boolean> {
  let done = false;
  void promise.then(() => {
    done = true;
  });
  for (let i = 0; i < 50 && !done; i++) await flush();
  return done;
}

test("an_exited_frame_does_not_hold_back_the_started_of_a_launch_in_its_chain", async () => {
  const w = await runnerWorld();
  await w.connect();
  const first = await result<Started>(w.launch());
  let second: Start | null = null;
  w.answerWith((start) => {
    second = start;
    return null;
  });
  const launching = w.launch();
  for (let i = 0; i < 50 && second === null; i++) await flush();
  const held = second as Start | null;
  if (held === null) throw new Error("the second start was not sent");
  w.send({ type: "exited", session: first.session, code: 0, reason: null });
  w.send({ type: "started", session: held.session, mode: held.mode, cloud: null });
  expect(await settles(launching)).toBe(true);
  expect(await result(launching)).toMatchObject({ kind: "started", session: held.session });
  expect(w.received.filter((m) => m.type === "stop")).toEqual([]);
  expect((await w.runners.placements.ofSession("work", first.session))?.live).toBe(false);
  await w.database.close();
});
// The handlers wait for the start's answer, as dispatch's ends wait behind a launch in their chain.
test("a_hello_waiting_on_a_start_another_link_answers_after_an_exited_is_welcomed", async () => {
  const w = world();
  const two = w.connect(machine(M2));
  await two.hello();
  const answer: Promise<StartAnswer> = w.hub.start(M2, START);
  w.events.exited = async () => {
    await answer;
  };
  w.events.welcome = async (_m, live) => {
    await answer;
    return live;
  };
  const one = w.connect(machine(M1));
  two.send({ type: "exited", session: S2, code: 0, reason: null });
  one.send({ type: "hello", version: "0.3.0", live: [], agents: {}, key: "a".repeat(64) });
  two.send({ type: "started", session: S1, mode: "default", cloud: null });
  expect(await settles(answer)).toBe(true);
  await flush();
  expect(one.received).toEqual([{ type: "welcome", machine: M1, live: [] }]);
});
