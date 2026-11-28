import { expect, test } from "bun:test";
import { CLOUD, flush, M1, M2, machine, S1, S2, START, world } from "./hub-world.ts";

test("hello_is_answered_by_welcome_and_only_then_is_the_machine_online", async () => {
  const w = world();
  w.events.keep = [S1];
  const r = w.connect();
  expect(w.hub.online("ada")).toEqual([]);
  await r.hello([S1, S2]);
  expect(w.events.calls).toEqual([`welcome ${M1} [${S1},${S2}]`, `welcomed ${M1}`]);
  expect(r.received).toEqual([{ type: "welcome", machine: M1, live: [S1] }]);
  expect(w.hub.online("ada").map((m) => [m.id, m.live])).toEqual([[M1, 1]]);
  expect(w.hub.online("bea")).toEqual([]);
});

test("once_welcomed_the_hub_reports_the_machine_and_a_say_from_that_report_is_sent", async () => {
  const w = world();
  const said: boolean[] = [];
  w.events.onWelcomed = (m) => {
    said.push(w.hub.say(m, S1, 3, "Resent.", null));
  };
  const r = w.connect();
  await r.hello([S1]);
  expect(w.events.calls).toEqual([`welcome ${M1} [${S1}]`, `welcomed ${M1}`]);
  expect(said).toEqual([true]);
  expect(r.received).toEqual([
    { type: "welcome", machine: M1, live: [S1] },
    { type: "say", session: S1, upTo: 3, text: "Resent.", cloud: null },
  ]);
});

test("a_resend_longer_than_the_frame_queue_keeps_the_link_and_its_answers_are_handled", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  let release = () => {};
  w.events.onWelcomed = async (m) => {
    for (let upTo = 1; upTo <= 70; upTo++) w.hub.say(m, S1, upTo, `Message ${upTo}.`, null);
    await new Promise<void>((resolve) => {
      release = resolve;
    });
  };
  const r = w.connect();
  await r.hello([S1]);
  for (let upTo = 1; upTo <= 70; upTo++) {
    r.send({ type: "relayed", session: S1, upTo });
    await flush();
  }
  expect(w.hub.online("ada")).toHaveLength(1);
  expect(w.events.calls.filter((call) => call.startsWith("relayed"))).toHaveLength(70);
  release();
});

test("a_failing_welcomed_listener_is_logged_and_leaves_the_link_open", async () => {
  const w = world();
  w.events.onWelcomed = () => {
    throw new Error("store down");
  };
  const r = w.connect();
  await r.hello();
  expect(w.hub.online("ada")).toHaveLength(1);
  expect(w.log).toEqual([`runner ${M1}: resending after the welcome failed`]);
});

test("start_sends_the_frame_and_answers_the_runners_started", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answer = w.hub.start(M1, START);
  expect(r.received.at(-1)).toEqual(START);
  r.send({ type: "started", session: S1, mode: "default", cloud: null });
  expect(await answer).toEqual({ kind: "started", mode: "default", cloud: null });
  expect(w.hub.online("ada")[0]?.live).toBe(1);
});

test("start_answers_the_runners_refusal", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answer = w.hub.start(M1, START);
  r.send({ type: "refused", session: S1, reason: "busy" });
  expect(await answer).toEqual({ kind: "refused", reason: "busy" });
});

test("a_cloud_start_answers_started_with_its_cloud_id", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answer = w.hub.start(M1, { ...CLOUD, session: S2 });
  r.send({ type: "started", session: S2, mode: "", cloud: "session_Ab9" });
  expect(await answer).toEqual({ kind: "started", mode: "", cloud: "session_Ab9" });
});

test.each([
  ["a session not pending", { type: "started", session: S2, mode: "default", cloud: null }],
  ["another mode", { type: "started", session: S1, mode: "acceptEdits", cloud: null }],
  ["a cloud ID for a local start", { type: "started", session: S1, mode: "", cloud: "session_A" }],
  ["a refusal for a session not pending", { type: "refused", session: S2, reason: "busy" }],
] as const)(
  "a_started_or_refused_that_answers_no_pending_start_is_dropped_and_logged_by_type %s",
  async (_, message) => {
    const w = world();
    const r = w.connect();
    await r.hello();
    let settled = false;
    void w.hub.start(M1, START).then(() => {
      settled = true;
    });
    r.send(message);
    await flush();
    expect(settled).toBe(false);
    expect(w.log).toEqual([`runner ${M1}: dropped a ${message.type} frame`]);
    expect(r.pair.closed).toBeNull();
  },
);

test("a_started_from_another_machine_is_dropped", async () => {
  const w = world();
  const one = w.connect(machine(M1));
  const two = w.connect(machine(M2));
  await one.hello();
  await two.hello();
  let settled = false;
  void w.hub.start(M1, START).then(() => {
    settled = true;
  });
  two.send({ type: "started", session: S1, mode: "default", cloud: null });
  await flush();
  expect(settled).toBe(false);
  expect(w.log).toEqual([`runner ${M2}: dropped a started frame`]);
});

test("start_answers_lost_when_the_link_closes", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answer = w.hub.start(M1, START);
  r.pair.b.close(1006, "");
  expect(await answer).toEqual({ kind: "lost" });
  await flush();
  expect(w.events.calls.at(-1)).toBe(`lost ${M1}`);
  expect(w.hub.online("ada")).toEqual([]);
});

test("a_send_the_socket_refuses_counts_as_a_closed_link", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  r.pair.a.writable = false;
  expect(await w.hub.start(M1, START)).toEqual({ kind: "lost" });
  expect(r.pair.closed).toEqual({ code: 4010, reason: "the runner did not read; reconnect" });
  expect(w.hub.say(M1, S1, 1, "hi", null)).toBe(false);
});

test("start_answers_lost_after_90_seconds_without_an_answer", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  let answer: unknown = null;
  void w.hub.start(M1, START).then((a) => {
    answer = a;
  });
  for (const ms of [30_000, 30_000, 29_999]) {
    w.timers.advance(ms);
    r.send({ type: "pong" });
  }
  await flush();
  expect(answer).toBeNull();
  w.timers.advance(1);
  await flush();
  expect(answer).toEqual({ kind: "lost" });
  expect(r.pair.closed).toBeNull();
  r.send({ type: "started", session: S1, mode: "default", cloud: null });
  await flush();
  expect(w.log).toEqual([`runner ${M1}: dropped a started frame`]);
});

test("start_on_a_machine_without_a_link_answers_lost", async () => {
  const w = world();
  expect(await w.hub.start(M1, START)).toEqual({ kind: "lost" });
  const r = w.connect();
  expect(await w.hub.start(M1, START)).toEqual({ kind: "lost" });
  expect(r.received).toEqual([]);
});

test("the_server_pings_every_30_seconds_and_drops_a_link_silent_for_90", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  w.timers.advance(30_000);
  expect(r.received.filter((f) => f.type === "ping").length).toBe(1);
  w.timers.advance(30_000);
  r.send({ type: "pong" });
  await flush();
  w.timers.advance(89_999);
  expect(r.pair.closed).toBeNull();
  expect(r.received.filter((f) => f.type === "ping").length).toBe(4);
  w.timers.advance(1);
  expect(r.pair.closed).toEqual({ code: 4008, reason: "no frame for 90 seconds; reconnect" });
  await flush();
  expect(w.timers.count).toBe(0);
});

test("a_revoked_machine_is_closed_at_the_next_ping", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  w.valid.ok = false;
  w.timers.advance(30_000);
  await flush();
  expect(r.pair.closed).toEqual({
    code: 4003,
    reason: "the machine or its key is not known; register the machine again",
  });
});

test("a_second_link_of_a_machine_closes_the_first", async () => {
  const w = world();
  const first = w.connect();
  await first.hello();
  const pending = w.hub.start(M1, START);
  const second = w.connect();
  expect(first.pair.closed).toEqual({
    code: 4004,
    reason: "another runner connected as this machine; stop one of them",
  });
  expect(await pending).toEqual({ kind: "lost" });
  await second.hello();
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("lost"))).toEqual([]);
  expect(w.hub.online("ada").length).toBe(1);
  const again = w.hub.start(M1, START);
  expect(second.received.at(-1)).toEqual(START);
  second.send({ type: "refused", session: S1, reason: "limit" });
  expect(await again).toEqual({ kind: "refused", reason: "limit" });
});
