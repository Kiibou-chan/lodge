import { expect, test } from "bun:test";
import { flush, KEY, M1, M2, machine, S1, S2, START, world } from "./hub-world.ts";

test("a_frame_before_hello_closes_the_link", async () => {
  const w = world();
  const r = w.connect();
  r.send({ type: "pong" });
  await flush();
  expect(r.pair.closed).toEqual({ code: 4002, reason: "say hello first; update the runner" });
});

test("a_second_hello_closes_the_link", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  await r.hello();
  expect(r.pair.closed).toEqual({
    code: 4002,
    reason: "hello was already said; reconnect instead",
  });
});

test.each([
  ['{"type":"shout"}', "frame refused (type: unknown); update the runner"],
  ['{"type":"pong","x":"y"}', "frame refused (unknown field); update the runner"],
  [`{"type":"pong","${"x".repeat(500)}":1}`, "frame refused (unknown field); update the runner"],
  ["not json", "frame refused (frame: not JSON); update the runner"],
  [`"${"x".repeat(3 * 1024 * 1024)}"`, "frame refused (frame: over 2 MiB); update the runner"],
  [
    `{"type":"reply","session":"x","text":"t"}`,
    "frame refused (session: must be a r- ID); update the runner",
  ],
])("a_frame_that_breaks_the_protocol_closes_with_a_named_reason %#", async (text, reason) => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello();
  r.raw(text);
  expect(r.pair.closed).toEqual({ code: 4002, reason });
  await flush();
  expect(w.events.calls.filter((c) => !c.startsWith("welcome") && !c.startsWith("lost"))).toEqual(
    [],
  );
});

test("a_machine_speaks_only_for_sessions_placed_on_it", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello();
  r.send({ type: "reply", session: S2, text: "not mine" });
  r.send({ type: "exited", session: S2, code: 0 });
  r.send({ type: "reply", session: S1, text: "mine" });
  r.send({ type: "exited", session: S1, code: 0 });
  await flush();
  expect(w.events.calls.filter((c) => !c.startsWith("placedOn"))).toEqual([
    `welcome ${M1} []`,
    `reply ${M1} ${S1} mine`,
    `exited ${M1} ${S1} 0`,
  ]);
  expect(w.log).toEqual([
    `runner ${M1}: dropped a reply frame`,
    `runner ${M1}: dropped a exited frame`,
  ]);
});

test("a_local_relayed_needs_the_placement_and_a_position_that_was_sent", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello();
  r.send({ type: "relayed", session: S1, upTo: 3 });
  await flush();
  expect(w.hub.say(M1, S1, 5, "hello", null)).toBe(true);
  expect(r.received.at(-1)).toEqual({
    type: "say",
    session: S1,
    upTo: 5,
    text: "hello",
    cloud: null,
  });
  r.send({ type: "relayed", session: S1, upTo: 6 });
  r.send({ type: "relayed", session: S1, upTo: 5 });
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("relayed"))).toEqual([`relayed ${M1} ${S1} 5`]);
  expect(w.log).toEqual([
    `runner ${M1}: dropped a relayed frame`,
    `runner ${M1}: dropped a relayed frame`,
  ]);
});

test("a_cloud_follow_up_through_a_second_runner_is_relayed_once_and_the_first_is_not_heard", async () => {
  const w = world();
  const one = w.connect(machine(M1));
  const two = w.connect(machine(M2));
  await one.hello();
  await two.hello();
  expect(w.hub.say(M1, S2, 1, "first", "session_Ab9")).toBe(true);
  expect(w.hub.say(M2, S2, 2, "second", "session_Ab9")).toBe(true);
  one.send({ type: "relayed", session: S2, upTo: 1 });
  two.send({ type: "relayed", session: S2, upTo: 2 });
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("relayed"))).toEqual([`relayed ${M2} ${S2} 2`]);
  expect(w.events.calls.filter((c) => c.startsWith("placedOn"))).toEqual([]);
  expect(w.log).toEqual([`runner ${M1}: dropped a relayed frame`]);
});

test("stop_and_say_answer_false_for_a_machine_without_a_link", async () => {
  const w = world();
  expect(w.hub.stop(M1, S1)).toBe(false);
  expect(w.hub.say(M1, S1, 1, "x", null)).toBe(false);
  const r = w.connect();
  await r.hello();
  expect(w.hub.stop(M1, S1)).toBe(true);
  expect(r.received.at(-1)).toEqual({ type: "stop", session: S1 });
});

test("frames_are_handled_in_order_one_at_a_time", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello();
  for (let i = 0; i < 5; i++) r.send({ type: "reply", session: S1, text: `${i}` });
  r.send({ type: "exited", session: S1, code: null });
  await flush();
  expect(
    w.events.calls.filter((c) => !c.startsWith("placedOn") && !c.startsWith("welcome")),
  ).toEqual([...[0, 1, 2, 3, 4].map((i) => `reply ${M1} ${S1} ${i}`), `exited ${M1} ${S1} null`]);
});

test("a_runner_that_floods_frames_faster_than_they_are_handled_is_closed", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  w.events.hang = true;
  for (let i = 0; i < 64; i++) r.send({ type: "reply", session: S1, text: "x" });
  expect(r.pair.closed).toBeNull();
  r.send({ type: "reply", session: S1, text: "x" });
  expect(r.pair.closed).toEqual({
    code: 4009,
    reason: "the runner sent faster than the server reads; reconnect",
  });
});

test("queued_frames_are_bounded_by_their_size_too", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  w.events.hang = true;
  const big = "x".repeat(1024 * 1024);
  for (let i = 0; i < 7; i++) r.send({ type: "reply", session: S1, text: big });
  expect(r.pair.closed).toBeNull();
  r.send({ type: "reply", session: S1, text: big });
  expect(r.pair.closed?.code).toBe(4009);
});

test("pongs_and_frames_after_the_link_closed_are_not_queued", async () => {
  const w = world();
  w.events.hang = true;
  const r = w.connect();
  await r.hello();
  for (let i = 0; i < 200; i++) r.send({ type: "pong" });
  expect(r.pair.closed).toBeNull();
});

test("a_failing_event_handler_closes_the_link_without_its_message", async () => {
  const w = world();
  w.events.failWelcome = true;
  const r = w.connect();
  await r.hello();
  expect(r.pair.closed).toEqual({ code: 1011, reason: "the server failed; reconnect" });
  expect(w.log).toEqual([`runner ${M1}: handling a hello frame failed`]);
});

test("pending_starts_are_bounded_per_machine", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const answers = Array.from({ length: 64 }, (_, i) =>
    w.hub.start(M1, { ...START, session: `r-${i.toString().padStart(6, "0")}` }),
  );
  expect(await w.hub.start(M1, { ...START, session: "r-zzzzzz" })).toEqual({ kind: "lost" });
  expect(await w.hub.start(M1, START)).toEqual({ kind: "lost" });
  expect(r.received.filter((f) => f.type === "start").length).toBe(64);
  r.pair.b.close(1000, "");
  expect(new Set((await Promise.all(answers)).map((a) => a.kind))).toEqual(new Set(["lost"]));
});

test("the_log_never_holds_a_frames_text_token_or_brief", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  const r = w.connect();
  await r.hello();
  void w.hub.start(M1, START);
  r.send({ type: "reply", session: S2, text: "secret reply" });
  r.send({ type: "started", session: S2, mode: "default", cloud: null });
  r.raw(`{"type":"pong","lodge_secret0token":1}`);
  await flush();
  const all = w.log.join("\n");
  for (const secret of ["secret reply", "lodge_secret0token", "do the task", KEY])
    expect(all).not.toContain(secret);
});
