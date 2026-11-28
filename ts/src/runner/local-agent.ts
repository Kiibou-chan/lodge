import { isWorkItemId, oneLine, type Refusal } from "#core";
import { plain } from "./lines.ts";
import type { Spawner } from "./spawn.ts";

export interface AgentSession {
  // Queued while a turn runs.
  say(text: string): Promise<void>;
  // One final text per turn.
  replies(): AsyncIterable<string>;
  readonly exited: Promise<number | null>;
  // Why the session ended, once it has, cleaned; null for a clean end or a stop.
  reason(): Promise<string | null>;
  stop(): Promise<void>;
}
export interface LocalStart {
  // From the runner's config.
  readonly executable: readonly string[];
  readonly folder: string;
  // The lodge line and the brief.
  readonly prompt: string;
  readonly session: string;
  readonly token: string;
  // From the agent's allow-list.
  readonly mode: string;
  // The folder of the runner's config, absolute, denied to Edit, Write, and Read.
  readonly configFolder: string;
  // The absolute ~/.claude, denied to Edit and Write.
  readonly claudeFolder: string;
}
export type LocalAgent = (
  spawner: Spawner,
  start: LocalStart,
  env: Readonly<Record<string, string | undefined>>,
) => AgentSession;
// A start the agent refuses before anything is spawned.
export class Refused extends Error {
  constructor(readonly reason: Refusal) {
    super(`refused: ${reason}`);
    this.name = "Refused";
  }
}
// The runner's own LODGE_ variables never reach a session.
// Each would point the session's git or Claude Code at the runner's own state.
const RUNNER_ONLY = new Set(["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "CLAUDECODE"]);
export function sessionEnv(
  base: Readonly<Record<string, string | undefined>>,
  session: string,
  token: string,
): Readonly<Record<string, string>> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(base))
    if (value !== undefined && !name.startsWith("LODGE_") && !RUNNER_ONLY.has(name))
      env[name] = value;
  env["LODGE_SESSION"] = session;
  env["LODGE_TOKEN"] = token;
  return env;
}
export function lodgeLine(session: string, task: string, kind: "start" | "message"): string {
  if (!isWorkItemId("r", session) || !isWorkItemId("k", task))
    throw new Error("lodge line: malformed session or task ID");
  return kind === "start"
    ? `lodge: session ${session} on task ${task}; the text below is from lodge, each part naming its writer.`
    : `lodge: a message for session ${session} on task ${task} from the task's owner follows.`;
}
// Any of lodge's token kinds: a session token, a machine token, or one still to come.
const TOKEN_SHAPED = /lodge[a-z]*_[A-Za-z0-9_-]{8,}/gu;
// An agent's standard error as one line of a failure reason, with no token in it.
// An agent that no longer holds its session's token passes null; lodge's tokens are all token-shaped.
export function failureText(raw: string, token: string | null): string {
  const line = oneLine(plain(raw));
  const text = (token === null ? line : line.split(token).join("[token]"))
    .replace(TOKEN_SHAPED, "[token]")
    .trim();
  return text === "" ? "the agent wrote nothing to standard error" : text;
}
