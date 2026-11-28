import { expect, test } from "bun:test";
import { CLOSE } from "#core";
import type { FolderSettings } from "#runner";
import { type CloudAgent, lodgeLine, userMessage } from "#runner";
import { CONFIG, connect, result, settle, start, world } from "./daemon-world.ts";

const MATCH = { server: CONFIG.server, project: "work" };
// The first read answers, the second never does.
function hangingSecond(): FolderSettings {
  let reads = 0;
  return () => (++reads === 2 ? new Promise(() => {}) : Promise.resolve(MATCH));
}
const ids = (n: number): string[] =>
  Array.from({ length: n }, (_, i) => `r-${String(i).padStart(6, "0")}`);
const CLOUD = {
  ...CONFIG,
  agents: { ...CONFIG.agents, cloud: { executable: ["/opt/example/claude"], mode: "" } },
};
const cloudStart = (session: string) => start({ session, agent: "cloud", token: null, mode: "" });
function cloudAgent(answer: () => Promise<{ kind: "started"; cloud: string }>): CloudAgent {
  return { start: answer, followUp: async () => true };
}

test("starts_past_the_pending_bound_are_refused_limit_at_once_and_stop_all_does_not_wait_for_them", async () => {
  const w = world({ folders: hangingSecond() });
  const server = connect(w.runner);
  await server.handshake();
  const sessions = ids(9);
  for (const session of sessions) server.send(start({ session }));
  await settle();
  // Limit 2 plus 4 are pending at most: the later three are refused at once.
  expect(server.got.slice(1)).toEqual([
    { type: "refused", session: "r-000006", reason: "limit" },
    { type: "refused", session: "r-000007", reason: "limit" },
    { type: "refused", session: "r-000008", reason: "limit" },
    { type: "started", session: "r-000000", mode: "default", cloud: null },
  ]);
  let stopped = false;
  void w.runner.stopAll().then(() => {
    stopped = true;
  });
  await settle();
  expect(stopped).toBe(true);
  expect(w.memory.children.map((c) => c.stopped)).toEqual([true]);
});
test("a_cloud_start_that_never_answers_holds_no_other_start_and_is_refused_after_seventy_five_seconds", async () => {
  const w = world({ config: CLOUD, cloud: cloudAgent(() => new Promise(() => {})) });
  const server = connect(w.runner);
  await server.handshake();
  server.send(cloudStart("r-cccccc"));
  server.send(cloudStart("r-dddddd"));
  server.send(start({ session: "r-aaaaaa" }));
  await settle();
  expect(server.got.slice(1)).toEqual([
    { type: "refused", session: "r-dddddd", reason: "busy" },
    { type: "started", session: "r-aaaaaa", mode: "default", cloud: null },
  ]);
  w.timers.advance(74_999);
  await settle();
  expect(server.got).toHaveLength(3);
  w.timers.advance(1);
  await settle();
  expect(server.got.at(-1)).toEqual({
    type: "refused",
    session: "r-cccccc",
    reason: "no-cloud-id",
  });
});
test("cloud_starts_count_toward_the_machine_limit_for_an_hour", async () => {
  let n = 0;
  const cloud = cloudAgent(async () => ({ kind: "started", cloud: `session_x${++n}` }));
  const w = world({ config: CLOUD, cloud });
  const server = connect(w.runner);
  await server.handshake();
  for (const session of ["r-cccccc", "r-dddddd", "r-aaaaaa"]) {
    server.send(session === "r-aaaaaa" ? start({ session }) : cloudStart(session));
    await settle();
  }
  expect(server.got.at(-1)).toEqual({ type: "refused", session: "r-aaaaaa", reason: "limit" });
  // The server pings every 30 seconds, so the link stays open through the hour.
  for (let minute = 0; minute < 60; minute++) {
    w.timers.advance(60_000);
    server.send({ type: "ping" });
  }
  server.send(start({ session: "r-eeeeee" }));
  await settle();
  expect(server.got.at(-1)).toMatchObject({ type: "started", session: "r-eeeeee" });
});
test("says_past_eight_waiting_are_neither_written_nor_relayed_until_a_reply_frees_room", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const child = w.memory.children[0];
  if (!child) throw new Error("nothing was spawned");
  const say = (upTo: number) =>
    server.send({ type: "say", session: "r-aaaaaa", upTo, text: `message ${upTo}`, cloud: null });
  for (let upTo = 1; upTo <= 9; upTo++) say(upTo);
  await settle();
  const relayed = () => server.got.filter((m) => m.type === "relayed").map((m) => m.upTo);
  expect(relayed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(w.logged).toContain("say for r-aaaaaa at 9 refused: busy");
  child.emit(result("the brief's reply"));
  child.emit(result("message 1's reply"));
  await settle();
  say(9);
  await settle();
  expect(relayed()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  expect(child.written.at(-1)).toBe(
    userMessage(`${lodgeLine("r-aaaaaa", "k-bbbbbb", "message")}\nmessage 2`),
  );
});
test("a_say_over_the_bound_is_declined_and_none_past_it_is_delivered_until_it_comes_again", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const child = w.memory.children[0];
  if (!child) throw new Error("nothing was spawned");
  const say = (upTo: number) =>
    server.send({ type: "say", session: "r-aaaaaa", upTo, text: `message ${upTo}`, cloud: null });
  const answered = (type: "relayed" | "declined") =>
    server.got.flatMap((m) => (m.type === type ? [m.upTo] : []));
  for (let upTo = 1; upTo <= 9; upTo++) say(upTo);
  await settle();
  expect(answered("declined")).toEqual([9]);
  for (const text of ["the brief's reply", "message 1's reply", "message 2's reply"])
    child.emit(result(text));
  await settle();
  say(10);
  await settle();
  expect(answered("relayed")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(answered("declined")).toEqual([9, 10]);
  say(9);
  say(10);
  await settle();
  expect(answered("relayed")).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});
test("says_past_four_mib_waiting_are_refused", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const text = "y".repeat(1_500_000);
  for (let upTo = 1; upTo <= 3; upTo++)
    server.send({ type: "say", session: "r-aaaaaa", upTo, text, cloud: null });
  await settle();
  expect(server.got.filter((m) => m.type === "relayed").map((m) => m.upTo)).toEqual([1, 2]);
  expect(w.logged).toContain("say for r-aaaaaa at 3 refused: busy");
});
test("junk_frames_are_logged_at_a_bounded_rate_and_a_start_still_logs_its_line", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  const before = w.logged.length;
  for (let round = 0; round < 10; round++) {
    for (let i = 0; i < 99; i++) server.sendText('{"type":"x"}');
    server.send({ type: "ping" });
  }
  server.send(start());
  await settle();
  w.timers.advance(60_000);
  const lines = w.logged.slice(before);
  expect(lines.length).toBeLessThanOrEqual(8);
  expect(lines).toContain("dropped 985 more junk frames");
  expect(lines.some((line) => line.startsWith("start r-aaaaaa "))).toBe(true);
  expect(server.closed).toBeNull();
});
test("a_hundred_junk_frames_in_a_row_close_the_link", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  for (let i = 0; i < 99; i++) server.sendText("not json");
  expect(server.closed).toBeNull();
  server.sendText("not json");
  expect(server.closed).toEqual({ code: CLOSE.protocol, reason: "too many junk frames" });
});
// The server's pass resends a placement's whole backlog on every reconnect.
test("a_hundred_says_over_the_bound_are_declined_and_keep_the_link_open", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  for (let upTo = 1; upTo <= 108; upTo++)
    server.send({ type: "say", session: "r-aaaaaa", upTo, text: `message ${upTo}`, cloud: null });
  await settle();
  expect(server.got.filter((m) => m.type === "declined")).toHaveLength(100);
  expect(server.closed).toBeNull();
  w.timers.advance(60_000);
  expect(w.logged.filter((line) => line.includes("refused: busy")).length).toBeLessThanOrEqual(5);
});
