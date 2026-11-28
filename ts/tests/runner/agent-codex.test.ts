import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { type AgentSession, bunSpawner, LOCAL_AGENTS, type LocalStart, lodgeLine } from "#runner";
import { agentWorld, alive, FAKE_CODEX } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";
import { MemoryChild, recordingSpawner } from "./memory-child.ts";

const world = agentWorld();
const TOKEN = "lodge_c4d8f2h6j1k5m9n3p7q0r4s8t2v6w0";
const BRIEF = "A synthetic brief about the gadget index, written for the fake Codex.";
const PROMPT = `${lodgeLine("r-cccccc", "k-cccccc", "start")}\n${BRIEF}`;
const THREAD = "0199a213-81c0-7800-8aa1-bbab2a035a53";
const START: LocalStart = {
  executable: ["/opt/example/codex"],
  folder: "/srv/example/work",
  prompt: PROMPT,
  session: "r-cccccc",
  token: TOKEN,
  mode: "read-only",
  configFolder: "/srv/example/config/lodge",
  claudeFolder: "/srv/example/home/.claude",
};
const RUNNER_ENV = { PATH: "/usr/bin", LODGE_TOKEN: "the runner's own" };
const FIRST = ["exec", "--json", "--sandbox", "read-only", "-"];
const LATER = ["exec", "resume", THREAD, "--json", "--sandbox", "read-only", "-"];
let open: AgentSession[] = [];
afterEach(async () => {
  for (const session of open) await session.stop();
  open = [];
});

function started(text: string = THREAD): string {
  return JSON.stringify({ type: "thread.started", thread_id: text });
}
function message(text: string): string {
  return JSON.stringify({
    type: "item.completed",
    item: { id: "item_0", type: "agent_message", text },
  });
}
const COMPLETED = JSON.stringify({ type: "turn.completed", usage: { input_tokens: 1 } });
// One whole turn as Codex prints it, then the process's exit.
function turn(child: MemoryChild, reply: string, code: number | null = 0, thread = THREAD): void {
  child.emit(started(thread));
  child.emit(JSON.stringify({ type: "turn.started" }));
  child.emit(message(reply));
  child.emit(COMPLETED);
  child.exit(code);
}
function inMemory(count = 3): {
  children: MemoryChild[];
  spawned: ReturnType<typeof recordingSpawner>["spawned"];
  session: AgentSession;
} {
  const children = Array.from({ length: count }, () => new MemoryChild());
  const { spawner, spawned } = recordingSpawner(...children);
  const session = LOCAL_AGENTS.codex(spawner, START, RUNNER_ENV);
  open.push(session);
  return { children, spawned, session };
}
async function take(session: AgentSession, count: number): Promise<string[]> {
  const seen: string[] = [];
  for await (const reply of session.replies()) {
    seen.push(reply);
    if (seen.length === count) break;
  }
  return seen;
}
async function settled(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

test("the_first_turn_runs_in_the_folder_with_the_executable_before_the_arguments", () => {
  const { spawned } = inMemory();
  expect(spawned).toHaveLength(1);
  expect(spawned[0]?.cwd).toBe("/srv/example/work");
  expect(spawned[0]?.argv).toEqual(["/opt/example/codex", ...FIRST]);
});
test("the_token_is_in_the_environment_and_in_no_argument_or_input", () => {
  const { spawned, children } = inMemory();
  expect(spawned[0]?.env).toMatchObject({
    PATH: "/usr/bin",
    LODGE_SESSION: "r-cccccc",
    LODGE_TOKEN: TOKEN,
  });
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
  expect(await session.exited).toBe(0);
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
// One real process per turn: the plan's Done case runs the fake through the real spawner.
test("a_fake_codex_session_runs_a_brief_and_one_follow_up", async () => {
  const log: string[] = [];
  const spawner = bunSpawner(new FakeTimers(), (line) => log.push(line), { isFolder: () => true });
  const start = { ...START, executable: FAKE_CODEX, folder: world.folder() };
  const env = { ...world.env({ replies: ["first", "second"] }), FAKE_AGENT_TOKEN: TOKEN };
  const session = LOCAL_AGENTS.codex(spawner, start, env);
  open.push(session);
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
    expect(t.token).toBe(true);
    expect(t.session).toBe("r-cccccc");
    expect(alive(t.pid)).toBe(false);
  }
  const outside = JSON.stringify([turns.map((t) => t.argv), log]);
  for (const secret of [TOKEN, BRIEF, "a message from the owner"])
    expect(outside).not.toContain(secret);
});
