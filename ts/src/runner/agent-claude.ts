import { modeRank } from "#core";
import {
  type AgentSession,
  errorsReason,
  type LocalAgent,
  Refused,
  sessionEnv,
} from "./local-agent.ts";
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
const ABSOLUTE = /^(?:\/[^/]+)+\/*$/u;
const DOTS = /\/\.{1,2}(?:\/|$)/u;
const UNCARRIED: readonly (readonly [RegExp, string])[] = [
  [/[\t\p{Z}]/u, "white space"],
  [/\p{Cc}/u, "a control character"],
  [/,/u, "a comma"],
  [/[{}]/u, "a brace"],
  [/[[\]]/u, "a bracket"],
  [/[()]/u, "a parenthesis"],
  [/\*/u, "an asterisk"],
  [/\?/u, "a question mark"],
  [/['"`]/u, "a quote"],
  [/\\/u, "a backslash"],
];

// Claude Code reads `//path` as the absolute path and `/path` as a path below the project.
// A space, a comma, or a brace inside the parentheses is matched literally; all are refused anyway.
export function absoluteRule(path: string): string {
  for (const [pattern, name] of UNCARRIED)
    if (pattern.test(path))
      throw new Error(
        `a permission rule cannot carry a folder path holding ${name}; rename the folder or check the rule by hand`,
      );
  if (!ABSOLUTE.test(path) || DOTS.test(path))
    throw new Error("a permission rule needs an absolute folder path without . or .. parts");
  return `/${path.replace(/\/+$/u, "")}`;
}
// Claude Code checks files against Edit and Read rules only; an Edit rule also stops Write and a
// shell copy or move into the path. A path rule is read in gitignore terms, where one with a slash
// inside is anchored to the session's folder, so each denied write also has its `**/` form.
export function deniedTools(configFolder: string, claudeFolder: string): readonly string[] {
  const config = `${absoluteRule(configFolder)}/**`;
  const claude = `${absoluteRule(claudeFolder)}/**`;
  return [
    ...DENIED_WRITES.flatMap((path) => [`Edit(${path})`, `Edit(**/${path})`]),
    `Edit(${config})`,
    `Read(${config})`,
    `Edit(${claude})`,
  ];
}
const PERMISSION_MODE: Readonly<Record<string, string>> = {
  default: "default",
  acceptEdits: "acceptEdits",
};
function conversation(child: Child, prompt: string): AgentSession {
  const waiting: string[] = [];
  const replies = new Queue<string>();
  let turn = true;
  let over = false;
  let stopped = false;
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
    async reason() {
      const code = await child.exited;
      if (stopped || code === 0) return null;
      if (child.cutOff()) return { by: "runner", code: "cut-off" };
      return errorsReason(await child.errors());
    },
    async stop() {
      stopped = true;
      child.endInput();
      await child.stop();
    },
  };
}
export const claudeCode: LocalAgent = (spawner, start, env) => {
  if (start.token === null) throw new Refused("malformed");
  if (modeRank("claude-code", start.mode) === null || !Object.hasOwn(PERMISSION_MODE, start.mode))
    throw new Refused("mode-off");
  const argv = [
    ...start.executable,
    "-p",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--verbose",
    "--permission-mode",
    PERMISSION_MODE[start.mode] as string,
    "--strict-mcp-config",
    "--disallowedTools",
    ...deniedTools(start.configFolder, start.claudeFolder),
  ];
  const child = spawner.pipe(argv, start.folder, sessionEnv(env, start.session, start.token));
  return conversation(child, start.prompt);
};
