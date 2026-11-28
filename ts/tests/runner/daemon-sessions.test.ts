import { expect, test } from "bun:test";
import { type FromRunner, runnerKey } from "#core";
import { lodgeLine, userMessage } from "#runner";
import {
  BRIEF,
  CONFIG,
  connect,
  type FakeServer,
  MACHINE_TOKEN,
  result,
  SESSION_TOKEN,
  settle,
  start,
  world,
} from "./daemon-world.ts";
import type { MemoryChild } from "./memory-child.ts";

async function running() {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start());
  await settle();
  const child = w.memory.children[0];
  if (!child) throw new Error("nothing was spawned");
  return { ...w, server, child };
}
const after = (server: FakeServer): FromRunner[] => server.got.slice(2);

test("two_says_at_one_position_deliver_once_and_are_relayed_twice", async () => {
  const { server, child } = await running();
  child.emit(result("first reply"));
  await settle();
  const say = {
    type: "say",
    session: "r-aaaaaa",
    upTo: 7,
    text: "Please go on.",
    cloud: null,
  } as const;
  server.send(say);
  server.send(say);
  await settle();
  expect(child.written).toEqual([
    userMessage(`${lodgeLine("r-aaaaaa", "k-bbbbbb", "start")}\n${BRIEF}`),
    userMessage(`${lodgeLine("r-aaaaaa", "k-bbbbbb", "message")}\nPlease go on.`),
  ]);
  expect(after(server)).toEqual([
    { type: "reply", session: "r-aaaaaa", text: "first reply" },
    { type: "relayed", session: "r-aaaaaa", upTo: 7 },
    { type: "relayed", session: "r-aaaaaa", upTo: 7 },
  ]);
});
test("a_say_for_a_session_not_live_here_is_dropped", async () => {
  const { server, child, logged } = await running();
  server.send({ type: "say", session: "r-cccccc", upTo: 1, text: "Hello.", cloud: null });
  await settle();
  expect(child.written).toHaveLength(1);
  expect(after(server)).toEqual([]);
  expect(logged.some((line) => line.includes("Hello."))).toBe(false);
});
test("a_reply_written_just_before_exit_arrives_before_exited_and_exited_arrives_once", async () => {
  const { server, child } = await running();
  child.emit(result("last words"));
  child.exit(0);
  await settle();
  expect(after(server)).toEqual([
    { type: "reply", session: "r-aaaaaa", text: "last words" },
    { type: "exited", session: "r-aaaaaa", code: 0, reason: null },
  ]);
  server.send({ type: "stop", session: "r-aaaaaa" });
  await settle();
  expect(after(server)).toHaveLength(2);
});
test("a_reply_over_256_kib_is_replaced_by_a_sentence_naming_its_size", async () => {
  const { server, child } = await running();
  child.emit(result("x".repeat(256 * 1024 + 1)));
  await settle();
  expect(after(server)).toEqual([
    {
      type: "reply",
      session: "r-aaaaaa",
      text: "lodge left out a reply of 262145 bytes, since a reply holds at most 256 KiB.",
    },
  ]);
});
test("an_ended_session_frees_its_folder_and_leaves_hello", async () => {
  const { runner, server, child } = await running();
  child.exit(0);
  await settle();
  const next = connect(runner);
  await next.handshake();
  expect(next.got[0]).toMatchObject({ type: "hello", live: [] });
  next.send(start({ session: "r-cccccc" }));
  await settle();
  expect(next.got.at(-1)).toMatchObject({ type: "started", session: "r-cccccc" });
  expect(server.closed).not.toBeNull();
});
test("a_stop_frame_stops_the_session", async () => {
  const { server, child } = await running();
  server.send({ type: "stop", session: "r-aaaaaa" });
  await settle();
  expect(child.stopped).toBe(true);
  expect(after(server)).toEqual([
    { type: "exited", session: "r-aaaaaa", code: null, reason: null },
  ]);
});
test("welcome_without_a_running_session_stops_it", async () => {
  const { runner, child } = await running();
  const next = connect(runner);
  await next.handshake([]);
  expect(child.stopped).toBe(true);
});
test("welcome_listing_a_running_session_keeps_it", async () => {
  const { runner, child } = await running();
  const next = connect(runner);
  await next.handshake(["r-aaaaaa"]);
  expect(child.stopped).toBe(false);
});
test("stop_all_leaves_no_child_and_reports_each_exit", async () => {
  const w = world();
  const server = connect(w.runner);
  await server.handshake();
  server.send(start({ session: "r-aaaaaa" }));
  server.send(start({ session: "r-cccccc" }));
  await settle();
  await w.runner.stopAll();
  expect(w.memory.children.map((c) => c.stopped)).toEqual([true, true]);
  expect(server.got.filter((m) => m.type === "exited")).toHaveLength(2);
  server.send(start({ session: "r-dddddd" }));
  await settle();
  expect(w.memory.children).toHaveLength(2);
});
test("the_log_of_a_full_run_holds_neither_token_runner_key_nor_brief", async () => {
  const { server, child, logged, timers } = await running();
  child.emit(result("a reply"));
  server.send({ type: "say", session: "r-aaaaaa", upTo: 3, text: "A message body.", cloud: null });
  server.send({ type: "ping" });
  await settle();
  child.exit(0);
  await settle();
  timers.advance(200_000);
  expect(logged).toContain(
    "start r-aaaaaa task k-bbbbbb project work agent claude-code mode default folder /srv/one starter person root k-bbbbbb depth 0",
  );
  expect(logged).toContain("end r-aaaaaa task k-bbbbbb exit 0");
  for (const secret of [
    SESSION_TOKEN,
    CONFIG.token,
    runnerKey(CONFIG.token),
    BRIEF,
    "A message body.",
    "a reply",
  ])
    expect(logged.filter((line) => line.includes(secret))).toEqual([]);
  for (const message of server.got.slice(1))
    for (const secret of [SESSION_TOKEN, CONFIG.token, BRIEF])
      expect(JSON.stringify(message).includes(secret)).toBe(false);
});
test("a_failed_session_ends_with_its_agents_reason_in_the_end_line_and_in_exited", async () => {
  const { server, child, logged } = await running();
  child.stderr = `boom with ${SESSION_TOKEN}\n`;
  child.exit(1);
  await settle();
  expect(logged).toContain(
    'end r-aaaaaa task k-bbbbbb exit 1; why it ended, in the agent\'s own words: "boom with [token]"',
  );
  expect(server.got.at(-1)).toEqual({
    type: "exited",
    session: "r-aaaaaa",
    code: 1,
    reason: { by: "agent", text: "boom with [token]" },
  });
});
test("a_reason_that_never_comes_holds_the_exit_back_no_longer_than_the_drain", async () => {
  const { server, child, logged, timers } = await running();
  child.errors = () => new Promise(() => {});
  child.exit(1);
  await settle();
  expect(server.got.filter((m) => m.type === "exited")).toEqual([]);
  timers.advance(1_000);
  await settle();
  expect(logged).toContain("end r-aaaaaa task k-bbbbbb exit 1");
  expect(server.got.at(-1)).toEqual({ type: "exited", session: "r-aaaaaa", code: 1, reason: null });
});
// A child whose stop waits until the test lets its process end.
function slowStop(child: MemoryChild): () => void {
  const { promise, resolve } = Promise.withResolvers<void>();
  child.stop = async () => {
    child.stopped = true;
    await promise;
    child.exit(null);
  };
  return resolve;
}
const SAY = {
  type: "say",
  session: "r-aaaaaa",
  upTo: 4,
  text: "One more thing.",
  cloud: null,
} as const;
test("a_say_after_a_stop_frame_is_neither_written_nor_relayed", async () => {
  const { server, child, logged } = await running();
  child.emit(result("first reply"));
  await settle();
  const release = slowStop(child);
  server.send({ type: "stop", session: "r-aaaaaa" });
  server.send(SAY);
  await settle();
  release();
  await settle();
  expect(child.written).toHaveLength(1);
  expect(after(server)).toEqual([
    { type: "reply", session: "r-aaaaaa", text: "first reply" },
    { type: "exited", session: "r-aaaaaa", code: null, reason: null },
  ]);
  expect(logged).toContain("say for r-aaaaaa dropped: the session is ending");
});
test("a_say_while_stop_all_runs_is_neither_written_nor_relayed_and_stop_all_resolves", async () => {
  const { runner, server, child } = await running();
  child.emit(result("first reply"));
  await settle();
  const release = slowStop(child);
  const stopped = runner.stopAll();
  server.send(SAY);
  await settle();
  release();
  await stopped;
  expect(child.written).toHaveLength(1);
  expect(after(server).map((m) => m.type)).toEqual(["reply", "exited"]);
});
// A lingering member of the old group would write beside the next session started in the folder.
test("a_session_that_exits_is_reported_and_its_slot_freed_only_once_its_group_is_halted", async () => {
  const { server, child, timers } = await running();
  const { promise, resolve } = Promise.withResolvers<void>();
  child.dying = promise;
  child.exit(1);
  await settle();
  timers.advance(1_000);
  await settle();
  expect(child.stopped).toBe(true);
  expect(server.got.filter((m) => m.type === "exited")).toEqual([]);
  resolve();
  await settle();
  expect(server.got.at(-1)).toEqual({
    type: "exited",
    session: "r-aaaaaa",
    code: 1,
    reason: { by: "runner", code: "silent" },
  });
});
// A session can read the runner's config or echo its own LODGE_TOKEN into a thread others read.
test("a_reply_holding_the_machine_token_or_a_session_token_reaches_the_server_scrubbed", async () => {
  const { server, child } = await running();
  child.emit(result(`config says ${MACHINE_TOKEN}; env says ${SESSION_TOKEN}.\nDone.`));
  await settle();
  expect(after(server)).toEqual([
    { type: "reply", session: "r-aaaaaa", text: "config says [token]; env says [token].\nDone." },
  ]);
});
