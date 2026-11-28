import { expect, test } from "bun:test";
import { flush, M1, M2, machine, S1, S2, START, world } from "./hub-world.ts";

test("live_counts_only_the_sessions_the_link_knows", async () => {
  const w = world();
  const r = w.connect();
  await r.hello([S1]);
  r.send({ type: "exited", session: S2, code: 0, reason: null });
  await flush();
  expect(w.hub.online("ada")[0]?.live).toBe(1);
  r.send({ type: "exited", session: S1, code: 0, reason: null });
  r.send({ type: "exited", session: S1, code: 0, reason: null });
  await flush();
  expect(w.hub.online("ada")[0]?.live).toBe(0);
});

test("an_exited_from_another_machine_keeps_the_last_say", async () => {
  const w = world();
  const one = w.connect(machine(M1));
  const two = w.connect(machine(M2));
  await one.hello([S1]);
  await two.hello();
  w.events.placed.add(`${M1} ${S1}`);
  expect(w.hub.say(M1, S1, 2, "hi", null)).toBe(true);
  two.send({ type: "exited", session: S1, code: 0, reason: null });
  one.send({ type: "relayed", session: S1, upTo: 2 });
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("relayed"))).toEqual([`relayed ${M1} ${S1} 2`]);
});

test("a_started_after_its_start_was_answered_lost_is_stopped", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answer = w.hub.start(M1, START);
  for (const ms of [30_000, 30_000, 30_000]) {
    w.timers.advance(ms);
    r.send({ type: "pong" });
  }
  expect(await answer).toEqual({ kind: "lost" });
  r.send({ type: "started", session: S1, mode: "default", cloud: null });
  await flush();
  expect(r.received.at(-1)).toEqual({ type: "stop", session: S1 });
  expect(w.hub.online("ada")[0]?.live).toBe(0);
});

test("a_second_started_for_a_live_session_stops_nothing", async () => {
  const w = world();
  const r = w.connect();
  await r.hello([S1]);
  r.send({ type: "started", session: S1, mode: "default", cloud: null });
  await flush();
  expect(r.received.filter((m) => m.type === "stop")).toEqual([]);
  expect(w.log).toEqual([`runner ${M1}: dropped a started frame`]);
});

test("a_late_cloud_started_is_not_stopped_through_the_runner", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  r.send({ type: "started", session: S2, mode: "", cloud: "session_Ab9" });
  await flush();
  expect(r.received.filter((m) => m.type === "stop")).toEqual([]);
});

test("a_declined_say_reaches_dispatch_under_the_checks_relayed_has", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello([S1]);
  r.send({ type: "declined", session: S1, upTo: 2 });
  await flush();
  expect(w.hub.say(M1, S1, 2, "hi", null)).toBe(true);
  r.send({ type: "declined", session: S1, upTo: 3 });
  r.send({ type: "declined", session: S1, upTo: 2 });
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("declined"))).toEqual([
    `declined ${M1} ${S1} 2`,
  ]);
  expect(w.log).toEqual([
    `runner ${M1}: dropped a declined frame`,
    `runner ${M1}: dropped a declined frame`,
  ]);
});
