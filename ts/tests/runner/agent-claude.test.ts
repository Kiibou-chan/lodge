import { expect, test } from "bun:test";
import {
  type AgentSession,
  bunSpawner,
  LOCAL_AGENTS,
  type LocalStart,
  lodgeLine,
  userMessage,
} from "#runner";
import { agentWorld, FAKE_CLAUDE, gone } from "./agent-world.ts";
import { FakeTimers } from "./fake-timers.ts";

const world = agentWorld();
const TOKEN = "lodge_k7q2v9x4m3n8p5r6t1w0y2z4a6b8c0";
const BRIEF = "A synthetic brief about the widget catalogue, written for the fake agent.";
const PROMPT = `${lodgeLine("r-aaaaaa", "k-aaaaaa", "start")}\n${BRIEF}`;

function launch(script: object = {}): {
  session: AgentSession;
  log: string[];
  timers: FakeTimers;
} {
  const log: string[] = [];
  const timers = new FakeTimers();
  const start: LocalStart = {
    executable: FAKE_CLAUDE,
    folder: world.folder(),
    prompt: PROMPT,
    session: "r-aaaaaa",
    token: TOKEN,
    mode: "default",
    configFolder: "/srv/example/config/lodge",
    claudeFolder: "/srv/example/home/.claude",
  };
  const env = { ...world.env(script), FAKE_AGENT_TOKEN: TOKEN, LODGE_TOKEN: "the runner's own" };
  const spawner = bunSpawner(timers, (line) => log.push(line));
  return { session: LOCAL_AGENTS["claude-code"](spawner, start, env), log, timers };
}
async function take(session: AgentSession, count: number): Promise<string[]> {
  const seen: string[] = [];
  if (count === 0) return seen;
  for await (const reply of session.replies()) {
    seen.push(reply);
    if (seen.length === count) break;
  }
  return seen;
}
async function finish(session: AgentSession): Promise<void> {
  await session.stop();
  await session.exited;
}

test("claude_code_is_started_with_exactly_the_fixed_arguments", async () => {
  const { session } = launch();
  await take(session, 1);
  await finish(session);
  expect(world.record().argv).toEqual([
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    "default",
    "--disallowedTools",
    "Edit(.claude/**)",
    "Write(.claude/**)",
    "Edit(.git/**)",
    "Write(.git/**)",
    "Edit(.lodge.toml)",
    "Write(.lodge.toml)",
    "Edit(.codex/**)",
    "Write(.codex/**)",
    "Edit(.mcp.json)",
    "Write(.mcp.json)",
    "Edit(//srv/example/config/lodge/**)",
    "Write(//srv/example/config/lodge/**)",
    "Read(//srv/example/config/lodge/**)",
    "Edit(//srv/example/home/.claude/**)",
    "Write(//srv/example/home/.claude/**)",
  ]);
});
test("the_token_is_in_the_environment_and_in_no_argument_or_log_line", async () => {
  const { session, log } = launch();
  await take(session, 1);
  await session.say("a message from the owner");
  await take(session, 1);
  await finish(session);
  const record = world.record();
  expect(record.token).toBe(true);
  expect(record.session).toBe("r-aaaaaa");
  expect(record.env).toContain("LODGE_TOKEN");
  const outside = JSON.stringify([record.argv, log]);
  for (const secret of [TOKEN, BRIEF, "a message from the owner"])
    expect(outside).not.toContain(secret);
});
test("the_prompt_is_the_first_line_of_standard_input", async () => {
  const { session } = launch();
  expect(await take(session, 1)).toEqual(["reply 1"]);
  await finish(session);
  expect(world.record().inputs[0]).toBe(userMessage(PROMPT));
});
test("two_messages_during_one_turn_are_answered_in_order", async () => {
  const { session } = launch({ delayMs: 200, replies: ["to the brief", "to one", "to two"] });
  await session.say("one");
  await session.say("two");
  expect(await take(session, 3)).toEqual(["to the brief", "to one", "to two"]);
  await finish(session);
  const record = world.record();
  expect(record.inputs).toEqual([userMessage(PROMPT), userMessage("one"), userMessage("two")]);
  expect(record.busy).toBe(0);
});
test("a_reply_split_across_two_chunks_arrives_whole", async () => {
  const { session } = launch({ split: true, replies: ["split in two"] });
  expect(await take(session, 1)).toEqual(["split in two"]);
  await finish(session);
});
test("replies_end_when_the_agent_exits", async () => {
  const { session } = launch({ halfLineExit: true });
  expect(await take(session, 5)).toEqual([]);
  expect(await session.exited).toBe(0);
});
test("a_message_after_exit_is_ignored", async () => {
  const { session, log } = launch({ halfLineExit: true });
  await session.exited;
  await session.say("too late");
  expect(log).toContain("write after exit ignored");
});
test("a_session_runs_a_prompt_and_two_messages_and_leaves_no_child", async () => {
  const { session } = launch({ replies: ["first", "second", "third"] });
  const replies = session.replies()[Symbol.asyncIterator]();
  expect((await replies.next()).value).toBe("first");
  await session.say("one");
  expect((await replies.next()).value).toBe("second");
  await session.say("two");
  expect((await replies.next()).value).toBe("third");
  const pid = world.record().pid;
  await finish(session);
  expect(await gone(pid)).toBe(true);
  expect((await replies.next()).done).toBe(true);
});
