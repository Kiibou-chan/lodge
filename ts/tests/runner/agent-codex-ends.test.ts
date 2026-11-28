import { afterEach, expect, test } from "bun:test";
import { REASON_LIMIT } from "#core";
import {
  COMPLETED,
  inMemory,
  LATER,
  message,
  settled,
  started,
  stopOpen,
  THREAD,
  TOKEN,
  take,
  turn,
} from "./codex-world.ts";
import { MemoryChild } from "./memory-child.ts";

afterEach(stopOpen);

test("a_malformed_thread_id_stops_the_turn_and_ends_the_session", async () => {
  const { children, spawned, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.emit(started(`-${THREAD.slice(1)}`));
  child.emit(message("never relayed"));
  child.emit(COMPLETED);
  expect(await session.exited).toBeNull();
  expect(child.stopped).toBe(true);
  expect(await take(session, 1)).toEqual([]);
  await session.say("one");
  expect(spawned).toHaveLength(1);
});
test("a_first_turn_without_a_thread_id_ends_the_session_after_its_reply", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  const replies = take(session, 2);
  child.emit(message("an answer"));
  child.emit(COMPLETED);
  child.exit(0);
  expect(await replies).toEqual(["an answer"]);
  expect(await session.exited).toBeNull();
  expect(await session.reason()).toEqual({ by: "runner", code: "no-thread" });
});
test("a_failed_turn_ends_the_session_with_its_exit_code", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  const replies = take(session, 1);
  child.emit(started());
  child.emit(JSON.stringify({ type: "turn.failed", error: { message: "a synthetic failure" } }));
  child.exit(1);
  expect(await replies).toEqual([]);
  expect(await session.exited).toBe(1);
});
test("a_turn_that_completes_but_exits_with_an_error_ends_the_session", async () => {
  const { children, spawned, session } = inMemory();
  const replies = take(session, 2);
  turn(children[0] as MemoryChild, "to the brief", 3);
  expect(await replies).toEqual(["to the brief"]);
  expect(await session.exited).toBe(3);
  await session.say("one");
  expect(spawned).toHaveLength(1);
});
test("stop_during_a_turn_stops_the_child_and_ends_the_session", async () => {
  const { children, session } = inMemory();
  await session.say("queued");
  await session.stop();
  expect(children[0]?.stopped).toBe(true);
  expect(await session.exited).toBeNull();
  expect(await take(session, 1)).toEqual([]);
});
test("stop_between_turns_ends_the_session_without_spawning", async () => {
  const { children, spawned, session } = inMemory();
  turn(children[0] as MemoryChild, "to the brief");
  await settled();
  await session.stop();
  expect(await session.exited).toBeNull();
  await session.say("too late");
  expect(spawned).toHaveLength(1);
});
test("a_spawn_failing_for_a_later_turn_ends_the_session", async () => {
  const { children, session } = inMemory(1);
  turn(children[0] as MemoryChild, "to the brief");
  await settled();
  await session.say("one");
  expect(await session.exited).toBeNull();
});
test("an_unfinished_turn_exiting_cleanly_ends_the_session_with_null", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.emit(started());
  child.emit(message("half a turn"));
  child.exit(0);
  expect(await session.exited).toBeNull();
});
class Broken extends MemoryChild {
  override lines(): AsyncIterable<string> {
    return {
      [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("broken")) }),
    };
  }
}
test("an_error_reading_a_turn_stops_it_before_the_session_ends", async () => {
  const child = new Broken();
  const { session } = inMemory(0, [child]);
  expect(await session.exited).toBeNull();
  expect(child.stopped).toBe(true);
  expect(await session.reason()).toEqual({ by: "runner", code: "unreadable" });
});
test("a_later_thread_id_does_not_redirect_the_session", async () => {
  const other = "0199a213-81c0-7800-8aa1-000000000000";
  const { children, spawned, session } = inMemory();
  const first = children[0] as MemoryChild;
  first.emit(started());
  first.emit(started(other));
  turn(first, "to the brief", 0, other);
  await settled();
  await session.say("one");
  turn(children[1] as MemoryChild, "to one", 0, other);
  await settled();
  await session.say("two");
  expect(spawned.map((s) => s.argv.slice(1))).toEqual([
    ["exec", "--json", "--sandbox", "read-only", "-"],
    LATER,
    LATER,
  ]);
});
test("a_failed_turn_gives_its_cleaned_standard_error_without_the_token_as_the_reason", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.stderr = `\u001b[31mfatal\u001b[0m: not a git repository\nLODGE_TOKEN=${TOKEN}\n`;
  child.emit(started());
  child.exit(1);
  expect(await session.exited).toBe(1);
  expect(await session.reason()).toEqual({
    by: "agent",
    text: "fatal: not a git repository LODGE_TOKEN=[token]",
  });
});
test("a_malformed_thread_id_is_named_as_the_reason", async () => {
  const { children, session } = inMemory();
  (children[0] as MemoryChild).emit(started(`-${THREAD.slice(1)}`));
  expect(await session.reason()).toEqual({ by: "runner", code: "bad-thread" });
});
test("a_later_spawn_failure_is_named_as_the_reason", async () => {
  const { children, session } = inMemory(1);
  turn(children[0] as MemoryChild, "to the brief");
  await settled();
  await session.say("one");
  expect(await session.reason()).toEqual({ by: "runner", code: "turn-unstarted" });
});
test("a_stopped_session_has_no_reason", async () => {
  const { children, session } = inMemory();
  (children[0] as MemoryChild).stderr = "something";
  await session.stop();
  expect(await session.reason()).toBeNull();
});
test("a_failed_turns_reason_is_its_message_on_standard_output_cleaned", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.stderr = "ERROR codex_models_manager: an unrelated line\n";
  child.emit(started());
  child.emit(JSON.stringify({ type: "turn.failed", error: { message: "older" } }));
  const message = `\u001b[31mThe model\u001b[0m is not supported\nLODGE_TOKEN=${TOKEN}`;
  child.emit(JSON.stringify({ type: "turn.failed", error: { message } }));
  child.exit(1);
  expect(await session.reason()).toEqual({
    by: "agent",
    text: "The model is not supported LODGE_TOKEN=[token]",
  });
});
test("a_blank_failed_turn_message_falls_through_to_standard_error", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.stderr = "the error on standard error\n";
  child.emit(started());
  child.emit(JSON.stringify({ type: "turn.failed", error: { message: " \n" } }));
  child.exit(1);
  expect(await session.reason()).toEqual({ by: "agent", text: "the error on standard error" });
});
test("a_failed_turn_with_nothing_to_say_is_the_runners_silent_code", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.emit(started());
  child.exit(1);
  expect(await session.reason()).toEqual({ by: "runner", code: "silent" });
});
test("a_failed_turns_message_is_bounded", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.emit(started());
  child.emit(JSON.stringify({ type: "turn.failed", error: { message: "x".repeat(100_000) } }));
  child.exit(1);
  const reason = await session.reason();
  expect(reason?.by === "agent" && reason.text.length).toBe(REASON_LIMIT);
});
test("a_turn_ended_by_the_line_limit_says_so", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.emit(started());
  child.cut = true;
  child.exit(null);
  expect(await session.reason()).toEqual({ by: "runner", code: "cut-off" });
});
test("the_exit_does_not_wait_for_a_standard_error_that_stays_open", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  child.errorsOpen = true;
  child.emit(started());
  child.exit(1);
  expect(await session.exited).toBe(1);
});
test("a_standard_error_released_after_the_exit_still_gives_the_reason", async () => {
  const { children, session } = inMemory();
  const child = children[0] as MemoryChild;
  let release: (text: string) => void = () => {};
  child.errors = () => new Promise((resolve) => (release = resolve));
  child.emit(started());
  child.exit(1);
  expect(await session.exited).toBe(1);
  release("late words\n");
  expect(await session.reason()).toEqual({ by: "agent", text: "late words" });
});
