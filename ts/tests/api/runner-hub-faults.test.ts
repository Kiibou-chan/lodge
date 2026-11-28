import { expect, test } from "bun:test";
import { FRAME_LIMIT } from "#core";
import { linkPair } from "../core/link-pair.ts";
import { flush, M1, machine, S1, S2, S3, START, world } from "./hub-world.ts";

test.each([
  ["a reply in a closed thread", S2, "done", `${S2} is closed`],
  ["a reply of only a zero-width space", S2, "​", "the message is empty"],
] as const)(
  "a_rejected_reply_is_dropped_and_the_link_and_other_sessions_stay_up %s",
  async (_, session, text, error) => {
    const w = world();
    w.events.placed.add(`${M1} ${S1}`).add(`${M1} ${S2}`);
    w.events.refuseReply = (s, t) => (s === session && t === text ? error : null);
    const r = w.connect();
    await r.hello();
    let answer: unknown = null;
    void w.hub.start(M1, { ...START, session: S3 }).then((a) => {
      answer = a;
    });
    r.send({ type: "reply", session, text });
    await flush();
    expect(r.pair.closed).toBeNull();
    expect(answer).toBeNull();
    expect(w.log).toEqual([`runner ${M1}: handling a reply frame failed`]);
    r.send({ type: "reply", session: S1, text: "still here" });
    r.send({ type: "started", session: S3, mode: "default", cloud: null });
    await flush();
    expect(w.events.calls.at(-1)).toBe(`reply ${M1} ${S1} still here`);
    expect(answer).toEqual({ kind: "started", mode: "default", cloud: null });
    expect(w.hub.online("ada").map((m) => m.id)).toEqual([M1]);
  },
);

test("failed_frames_are_counted_and_logged_at_most_twice_a_minute", async () => {
  const w = world();
  w.events.placed.add(`${M1} ${S1}`);
  w.events.refuseReply = () => "the message is empty";
  const r = w.connect();
  await r.hello();
  for (let i = 0; i < 50; i++) r.send({ type: "reply", session: S1, text: `${i}` });
  await flush();
  expect(w.log).toEqual([`runner ${M1}: handling a reply frame failed`]);
  w.timers.advance(59_999);
  expect(w.log.length).toBe(1);
  w.timers.advance(1);
  expect(w.log).toEqual([
    `runner ${M1}: handling a reply frame failed`,
    `runner ${M1}: 49 more frames failed`,
  ]);
  r.send({ type: "reply", session: S1, text: "x" });
  r.send({ type: "reply", session: S1, text: "y" });
  await flush();
  expect(w.log.length).toBe(3);
  r.pair.b.close(1000, "");
  expect(w.log.at(-1)).toBe(`runner ${M1}: 1 more frames failed`);
  expect(w.timers.count).toBe(0);
  expect(r.pair.closed).toEqual({ code: 1000, reason: "" });
});

test("a_start_over_the_frame_limit_is_refused_and_never_sent", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const brief = '"'.repeat(1024 * 1024);
  expect(new TextEncoder().encode(brief).length).toBeLessThanOrEqual(1024 * 1024);
  expect(await w.hub.start(M1, { ...START, brief })).toEqual({
    kind: "refused",
    reason: "brief-too-long",
  });
  expect(w.hub.say(M1, S1, 1, "é".repeat(FRAME_LIMIT / 2), null)).toBe(false);
  expect(r.received.map((f) => f.type)).toEqual(["welcome"]);
  expect(r.pair.closed).toBeNull();
  expect(w.timers.count).toBe(2);
  expect(w.log).toEqual([
    `runner ${M1}: a start frame over 2 MiB was not sent`,
    `runner ${M1}: a say frame over 2 MiB was not sent`,
  ]);
  expect(w.hub.say(M1, S1, 1, "fits", null)).toBe(true);
});

test("the_server_remembers_the_last_say_of_at_most_4096_sessions", async () => {
  const w = world();
  const r = w.connect();
  await r.hello();
  const session = (i: number) => `r-${String(i).padStart(6, "0")}`;
  for (let i = 0; i <= 4096; i++) expect(w.hub.say(M1, session(i), 1, "x", "session_c")).toBe(true);
  r.send({ type: "relayed", session: session(0), upTo: 1 });
  r.send({ type: "relayed", session: session(1), upTo: 1 });
  r.send({ type: "relayed", session: session(4096), upTo: 1 });
  await flush();
  expect(w.events.calls.filter((c) => c.startsWith("relayed"))).toEqual([
    `relayed ${M1} ${session(1)} 1`,
    `relayed ${M1} ${session(4096)} 1`,
  ]);
  expect(w.log).toEqual([`runner ${M1}: dropped a relayed frame`]);
});

test("attach_says_whether_it_replaced_a_live_link_and_logs_it", () => {
  const w = world();
  expect(w.hub.attach(machine(M1), linkPair().a).replaced).toBe(false);
  expect(w.hub.attach(machine(M1), linkPair().a).replaced).toBe(true);
  expect(w.log).toEqual([`runner ${M1}: a second link replaced the first`]);
});
