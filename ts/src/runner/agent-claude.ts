import { modeRank } from "#core";
import { type AgentSession, type LocalAgent, Refused, sessionEnv } from "./local-agent.ts";
import { Queue } from "./queue.ts";
import type { Child } from "./spawn.ts";
import { streamEvent, userMessage } from "./stream-json.ts";

export const DENIED_WRITES: readonly string[] = [
  ".claude/**",
  ".git/**",
  ".lodge.toml",
  ".codex/**",
  ".mcp.json",
];
const PLAIN_ABSOLUTE = /^(?:\/[^/\p{Cc}()*?[\]\\]+)+\/*$/u;
const DOTS = /\/\.{1,2}(?:\/|$)/u;

// The planner's `//` form until K3 settles it.
export function absoluteRule(path: string): string {
  if (!PLAIN_ABSOLUTE.test(path) || DOTS.test(path))
    throw new Error("a path in a permission rule must be absolute and plain");
  return `/${path.replace(/\/+$/u, "")}`;
}
export function deniedTools(configFolder: string, claudeFolder: string): readonly string[] {
  const config = `${absoluteRule(configFolder)}/**`;
  const claude = `${absoluteRule(claudeFolder)}/**`;
  return [
    ...DENIED_WRITES.flatMap((path) => [`Edit(${path})`, `Write(${path})`]),
    `Edit(${config})`,
    `Write(${config})`,
    `Read(${config})`,
    `Edit(${claude})`,
    `Write(${claude})`,
  ];
}
function conversation(child: Child, prompt: string): AgentSession {
  const waiting: string[] = [];
  const replies = new Queue<string>();
  let turn = true;
  let over = false;
  void child.exited.then(() => {
    over = true;
  });
  child.write(userMessage(prompt));
  void (async () => {
    try {
      for await (const line of child.lines()) {
        const event = streamEvent(line);
        if (event.kind !== "result") continue;
        const next = waiting.shift();
        if (next === undefined) turn = false;
        else child.write(userMessage(next));
        replies.push(event.text);
      }
    } finally {
      replies.end();
    }
  })();
  return {
    async say(text) {
      if (over) child.write(userMessage(text));
      else if (turn) waiting.push(text);
      else {
        turn = true;
        child.write(userMessage(text));
      }
    },
    replies: () => replies.read(),
    exited: child.exited,
    async stop() {
      child.endInput();
      await child.stop();
    },
  };
}
export const claudeCode: LocalAgent = (spawner, start, env) => {
  if (modeRank("claude-code", start.mode) === null) throw new Refused("mode-off");
  const argv = [
    ...start.executable,
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    start.mode,
    "--disallowedTools",
    ...deniedTools(start.configFolder, start.claudeFolder),
  ];
  const child = spawner.pipe(argv, start.folder, sessionEnv(env, start.session, start.token));
  return conversation(child, start.prompt);
};
