import { afterEach, expect, test } from "bun:test";
import { mkdirSync, readFileSync } from "node:fs";
import { bunSpawner, LOCAL_AGENTS } from "#runner";
import { agentWorld, alive, FAKE_CODEX } from "./agent-world.ts";
import {
  BRIEF,
  COMPLETED,
  FIRST,
  inMemory,
  LATER,
  message,
  opened,
  PROMPT,
  START,
  settled,
  started,
  stopOpen,
  THREAD,
  TOKEN,
  take,
  turn,
} from "./codex-world.ts";
import { FakeTimers } from "./fake-timers.ts";
import type { MemoryChild } from "./memory-child.ts";

const world = agentWorld();
afterEach(stopOpen);

test("the_first_turn_runs_in_the_folder_with_the_executable_before_the_arguments", () => {
  const { spawned } = inMemory();
  expect(spawned).toHaveLength(1);
  expect(spawned[0]?.cwd).toBe("/srv/example/work");
  expect(spawned[0]?.argv).toEqual(["/opt/example/codex", ...FIRST]);
});
// A read-only Codex turn has no network, and its commands' output, echoed raw on standard output,
// would carry whatever its environment holds.
test("no_session_token_reaches_a_codex_turn", () => {
  const { spawned, children } = inMemory();
  expect(spawned[0]?.env).toEqual({ PATH: "/usr/bin", LODGE_SESSION: "r-cccccc" });
  expect(JSON.stringify([spawned[0]?.argv, children[0]?.written])).not.toContain(TOKEN);
});
test("the_prompt_is_the_whole_standard_input_of_the_first_turn", () => {
  const { spawned, children } = inMemory();
  expect(children[0]?.written).toEqual([PROMPT]);
  expect(children[0]?.inputEnded).toBe(true);
  expect(JSON.stringify(spawned[0]?.argv)).not.toContain(BRIEF);
});
test("a_turns_reply_is_its_last_agent_message", async () => {
  const { children, session } = inMemory();
  const replies = take(session, 1);
  const child = children[0] as MemoryChild;
  child.emit(started());
  child.emit(message("thinking aloud"));
  child.emit(JSON.stringify({ type: "item.completed", item: { type: "command_execution" } }));
  child.emit(message("the answer"));
  child.emit(COMPLETED);
  child.exit(0);
  expect(await replies).toEqual(["the answer"]);
});
test("a_later_message_resumes_the_thread_read_from_the_first_turn", async () => {
  const { children, spawned, session } = inMemory();
  const replies = take(session, 2);
  turn(children[0] as MemoryChild, "to the brief");
  await settled();
  await session.say("one");
  expect(spawned.map((s) => s.argv)).toEqual([
    ["/opt/example/codex", ...FIRST],
    ["/opt/example/codex", ...LATER],
  ]);
  expect(children[1]?.written).toEqual(["one"]);
  expect(children[1]?.inputEnded).toBe(true);
  turn(children[1] as MemoryChild, "to one");
  expect(await replies).toEqual(["to the brief", "to one"]);
});
test("two_messages_during_one_turn_are_answered_in_order", async () => {
  const { children, spawned, session } = inMemory();
  await session.say("one");
  await session.say("two");
  expect(spawned).toHaveLength(1);
  const replies = take(session, 3);
  turn(children[0] as MemoryChild, "to the brief");
  await settled();
  expect(spawned).toHaveLength(2);
  expect(children[1]?.written).toEqual(["one"]);
  turn(children[1] as MemoryChild, "to one");
  await settled();
  expect(children[2]?.written).toEqual(["two"]);
  turn(children[2] as MemoryChild, "to two");
  expect(await replies).toEqual(["to the brief", "to one", "to two"]);
  expect(spawned).toHaveLength(3);
});
test("a_malformed_line_is_skipped", async () => {
  const { children, session } = inMemory();
  const replies = take(session, 1);
  const child = children[0] as MemoryChild;
  child.emit("not json");
  child.emit('{"type":"item.completed","item":null}');
  child.emit("[]");
  turn(child, "still answered");
  expect(await replies).toEqual(["still answered"]);
});
// One real process per turn: the plan's Done case runs the fake through the real spawner.
test("a_fake_codex_session_runs_a_brief_and_one_follow_up", async () => {
  const log: string[] = [];
  const spawner = bunSpawner(new FakeTimers(), (line) => log.push(line), { isFolder: () => true });
  const start = { ...START, executable: FAKE_CODEX, folder: world.folder() };
  mkdirSync(`${world.folder()}/.git`);
  const env = { ...world.env({ replies: ["first", "second"] }), FAKE_AGENT_TOKEN: TOKEN };
  const session = LOCAL_AGENTS.codex(spawner, start, env);
  opened(session);
  const replies = session.replies()[Symbol.asyncIterator]();
  expect((await replies.next()).value).toBe("first");
  await session.say("a message from the owner");
  expect((await replies.next()).value).toBe("second");
  await session.stop();
  expect(await session.exited).toBeNull();
  expect((await replies.next()).done).toBe(true);
  const turns = JSON.parse(readFileSync(`${world.folder()}/record.json`, "utf8")) as {
    argv: string[];
    token: boolean;
    session: string | null;
    input: string;
    pid: number;
  }[];
  expect(turns.map((t) => t.argv)).toEqual([FIRST, LATER]);
  // Child.write ends each write with a newline.
  expect(turns.map((t) => t.input)).toEqual([`${PROMPT}\n`, "a message from the owner\n"]);
  for (const t of turns) {
    expect(t.token).toBe(false);
    expect(t.session).toBe("r-cccccc");
    expect(alive(t.pid)).toBe(false);
  }
  const outside = JSON.stringify([turns.map((t) => t.argv), log]);
  for (const secret of [TOKEN, BRIEF, "a message from the owner"])
    expect(outside).not.toContain(secret);
  for (const raw of ["thread.started", "agent_message", "On it."])
    expect(log.join("\n")).not.toContain(raw);
});
// The fake parses as the real Codex does, so only a process shows the runner's form is accepted.
test("a_folder_outside_a_git_repository_ends_the_session_with_codexs_own_sentence", async () => {
  const spawner = bunSpawner(new FakeTimers(), () => {}, { isFolder: () => true });
  const start = { ...START, executable: FAKE_CODEX, folder: world.folder() };
  const session = opened(LOCAL_AGENTS.codex(spawner, start, world.env()));
  expect(await session.exited).toBe(1);
  expect(await session.reason()).toEqual({
    by: "agent",
    text: "Not inside a trusted directory and --skip-git-repo-check was not specified.",
  });
});
// The fake is a script, so only running it shows what it prints for a list the real one refuses.
test("the_fake_refuses_sandbox_after_resume_in_the_real_codexs_words_and_never_json", () => {
  mkdirSync(`${world.folder()}/.git`);
  const run = (...args: string[]) =>
    Bun.spawnSync([...FAKE_CODEX, "exec", "resume", THREAD, ...args, "-"], {
      cwd: world.folder(),
      stdin: "ignore",
    });
  const late = run("--json", "--sandbox", "read-only");
  expect([late.exitCode, late.stderr.toString()]).toEqual([
    2,
    "error: unexpected argument '--sandbox' found\n  tip: to pass '--sandbox' as a value, use '-- --sandbox'\nUsage: codex exec resume --json <SESSION_ID> [PROMPT]\n",
  ]);
  expect(run("--json").stderr.toString()).not.toContain("'--json'");
});
