import { expect, test } from "bun:test";
import {
  type AgentSession,
  bunSpawner,
  deniedTools,
  LOCAL_AGENTS,
  type LocalStart,
  lodgeLine,
  Refused,
  userMessage,
} from "#runner";
import { agentWorld, alive, FAKE_CLAUDE } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";
import { MemoryChild, recordingSpawner } from "./memory-child.ts";

const world = agentWorld();
const TOKEN = "lodge_k7q2v9x4m3n8p5r6t1w0y2z4a6b8c0";
const BRIEF = "A synthetic brief about the widget catalogue, written for the fake agent.";
const PROMPT = `${lodgeLine("r-aaaaaa", "k-aaaaaa", "start")}\n${BRIEF}`;
const START: LocalStart = {
  executable: ["/opt/example/claude"],
  folder: "/srv/example/work",
  prompt: PROMPT,
  session: "r-aaaaaa",
  token: TOKEN,
  mode: "default",
  configFolder: "/srv/example/config/lodge",
  claudeFolder: "/srv/example/home/.claude",
};
const RUNNER_ENV = { PATH: "/usr/bin", LODGE_TOKEN: "the runner's own" };

function inMemory(): ReturnType<typeof recordingSpawner> & {
  child: MemoryChild;
  session: AgentSession;
} {
  const child = new MemoryChild();
  const recording = recordingSpawner(child);
  const session = LOCAL_AGENTS["claude-code"](recording.spawner, START, RUNNER_ENV);
  return { ...recording, child, session };
}
function result(text: string): string {
  return JSON.stringify({ type: "result", subtype: "success", result: text });
}
async function take(session: AgentSession, count: number): Promise<string[]> {
  const seen: string[] = [];
  for await (const reply of session.replies()) {
    seen.push(reply);
    if (seen.length === count) break;
  }
  return seen;
}

test("claude_code_is_started_with_exactly_the_fixed_arguments", () => {
  const { spawned } = inMemory();
  expect(spawned).toHaveLength(1);
  expect(spawned[0]?.cwd).toBe("/srv/example/work");
  expect(spawned[0]?.argv).toEqual([
    "/opt/example/claude",
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "default",
    "--strict-mcp-config",
    "--disallowedTools",
    "Edit(.claude/**)",
    "Edit(**/.claude/**)",
    "Edit(.git/**)",
    "Edit(**/.git/**)",
    "Edit(.lodge.toml)",
    "Edit(**/.lodge.toml)",
    "Edit(.codex/**)",
    "Edit(**/.codex/**)",
    "Edit(.mcp.json)",
    "Edit(**/.mcp.json)",
    "Edit(//srv/example/config/lodge/**)",
    "Read(//srv/example/config/lodge/**)",
    "Edit(//srv/example/home/.claude/**)",
  ]);
});
// `--disallowedTools` takes every later argument that is not an option as a rule, so it stays last.
test("no_mcp_server_of_the_folder_starts_and_the_deny_rules_end_the_list", () => {
  const argv = inMemory().spawned[0]?.argv ?? [];
  expect(argv).toContain("--strict-mcp-config");
  expect(argv).not.toContain("--mcp-config");
  const rules = argv.slice(argv.indexOf("--disallowedTools") + 1);
  expect(rules).toEqual([...deniedTools(START.configFolder, START.claudeFolder)]);
  expect(argv.indexOf("--strict-mcp-config")).toBeLessThan(argv.indexOf("--disallowedTools"));
});
test("a_claude_code_start_without_a_token_is_refused_before_anything_is_spawned", () => {
  const { spawner, spawned } = recordingSpawner(new MemoryChild());
  expect(() => LOCAL_AGENTS["claude-code"](spawner, { ...START, token: null }, RUNNER_ENV)).toThrow(
    new Refused("malformed"),
  );
  expect(spawned).toEqual([]);
});
test("the_token_is_in_the_environment_and_in_no_argument", () => {
  const { spawned } = inMemory();
  expect(spawned[0]?.env).toMatchObject({
    PATH: "/usr/bin",
    LODGE_SESSION: "r-aaaaaa",
    LODGE_TOKEN: TOKEN,
  });
  const argv = JSON.stringify(spawned[0]?.argv);
  for (const secret of [TOKEN, BRIEF]) expect(argv).not.toContain(secret);
});
test("the_prompt_is_the_first_line_of_standard_input", () => {
  const { child } = inMemory();
  expect(child.written).toEqual([userMessage(PROMPT)]);
});
test("two_messages_during_one_turn_are_answered_in_order", async () => {
  const { child, session } = inMemory();
  await session.say("one");
  await session.say("two");
  expect(child.written).toEqual([userMessage(PROMPT)]);
  const replies = take(session, 3);
  child.emit(JSON.stringify({ type: "assistant" }));
  child.emit(result("to the brief"));
  await Promise.resolve();
  child.emit(result("to one"));
  child.emit(result("to two"));
  expect(await replies).toEqual(["to the brief", "to one", "to two"]);
  expect(child.written).toEqual([userMessage(PROMPT), userMessage("one"), userMessage("two")]);
});
test("a_message_after_the_turn_is_sent_at_once", async () => {
  const { child, session } = inMemory();
  const replies = take(session, 1);
  child.emit(result("to the brief"));
  expect(await replies).toEqual(["to the brief"]);
  await session.say("one");
  expect(child.written).toEqual([userMessage(PROMPT), userMessage("one")]);
});
test("replies_end_when_the_agent_exits", async () => {
  const { child, session } = inMemory();
  child.exit(0);
  expect(await take(session, 5)).toEqual([]);
  expect(await session.exited).toBe(0);
});
test("a_message_after_exit_goes_to_the_child_which_ignores_it", async () => {
  const { child, session } = inMemory();
  child.exit(0);
  await session.exited;
  await session.say("too late");
  expect(child.late).toEqual([userMessage("too late")]);
});
test("stop_ends_input_and_stops_the_child", async () => {
  const { child, session } = inMemory();
  await session.stop();
  expect(child.inputEnded).toBe(true);
  expect(child.stopped).toBe(true);
  expect(await session.exited).toBeNull();
});
test("an_agent_failing_by_itself_gives_its_cleaned_standard_error_as_the_reason", async () => {
  const { child, session } = inMemory();
  child.stderr = `error: no such option\nLODGE_TOKEN=${TOKEN}\n`;
  child.exit(2);
  expect(await session.reason()).toEqual({
    by: "agent",
    text: "error: no such option LODGE_TOKEN=[token]",
  });
});
test("a_clean_exit_and_a_stop_have_no_reason", async () => {
  const clean = inMemory();
  clean.child.exit(0);
  expect(await clean.session.reason()).toBeNull();
  const stopped = inMemory();
  stopped.child.stderr = "something";
  await stopped.session.stop();
  expect(await stopped.session.reason()).toBeNull();
});
// One real process: the plan's Done case is a whole session through the real spawner and the fake.
test("a_session_runs_a_prompt_and_two_messages_and_leaves_no_child", async () => {
  const log: string[] = [];
  const spawner = bunSpawner(new FakeTimers(), (line) => log.push(line), { isFolder: () => true });
  const start = { ...START, executable: FAKE_CLAUDE, folder: world.folder() };
  const env = { ...world.env({ replies: ["first", "second", "third"] }), FAKE_AGENT_TOKEN: TOKEN };
  const session = LOCAL_AGENTS["claude-code"](spawner, start, env);
  const replies = session.replies()[Symbol.asyncIterator]();
  expect((await replies.next()).value).toBe("first");
  await session.say("one");
  expect((await replies.next()).value).toBe("second");
  await session.say("a message from the owner");
  expect((await replies.next()).value).toBe("third");
  const record = world.record();
  await session.stop();
  expect(await session.exited).toBeNull();
  expect(alive(record.pid)).toBe(false);
  expect((await replies.next()).done).toBe(true);
  expect(record.token).toBe(true);
  expect(record.session).toBe("r-aaaaaa");
  expect(record.inputs).toEqual([
    userMessage(PROMPT),
    userMessage("one"),
    userMessage("a message from the owner"),
  ]);
  const outside = JSON.stringify([record.argv, log]);
  for (const secret of [TOKEN, BRIEF, "a message from the owner"])
    expect(outside).not.toContain(secret);
});
test("a_session_ended_by_the_line_limit_says_so", async () => {
  const { child, session } = inMemory();
  child.cut = true;
  child.exit(null);
  expect(await session.reason()).toEqual({ by: "runner", code: "cut-off" });
});
test("a_failure_with_nothing_on_standard_error_is_the_runners_silent_code", async () => {
  const { child, session } = inMemory();
  child.stderr = " \n";
  child.exit(1);
  expect(await session.reason()).toEqual({ by: "runner", code: "silent" });
});
