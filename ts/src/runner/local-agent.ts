import { type EndReason, isWorkItemId, oneLine, REASON_LIMIT, type Refusal } from "#core";
import { plain } from "./lines.ts";
import type { Spawner } from "./spawn.ts";

export interface AgentSession {
  // Queued while a turn runs.
  say(text: string): Promise<void>;
  // One final text per turn.
  replies(): AsyncIterable<string>;
  readonly exited: Promise<number | null>;
  // Why the session ended, once it has, the agent's text cleaned; null for a clean end or a stop.
  reason(): Promise<EndReason | null>;
  stop(): Promise<void>;
}
export interface LocalStart {
  // From the runner's config.
  readonly executable: readonly string[];
  readonly folder: string;
  // The lodge line and the brief.
  readonly prompt: string;
  readonly session: string;
  // The session token for Claude Code; null for Codex, which gets none.
  readonly token: string | null;
  // From the agent's allow-list.
  readonly mode: string;
  // The folder of the runner's config, absolute, denied to Edit and Read.
  readonly configFolder: string;
  // The absolute ~/.claude, denied to Edit.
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
// The runner's environment less its own variables: what a cloud start or follow-up gets, since
// nothing on this machine reads a cloud session's ID from it.
export function agentEnv(
  base: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(base))
    if (value !== undefined && !name.startsWith("LODGE_") && !RUNNER_ONLY.has(name))
      env[name] = value;
  return env;
}
// A null token sets no LODGE_TOKEN.
export function sessionEnv(
  base: Readonly<Record<string, string | undefined>>,
  session: string,
  token: string | null,
): Readonly<Record<string, string>> {
  const env = agentEnv(base);
  env["LODGE_SESSION"] = session;
  if (token !== null) env["LODGE_TOKEN"] = token;
  return env;
}
export function lodgeLine(
  session: string,
  task: string,
  kind: "start" | "cloud" | "message",
): string {
  if (!isWorkItemId("r", session) || !isWorkItemId("k", task))
    throw new Error("lodge line: malformed session or task ID");
  if (kind === "message")
    return `lodge: a message for session ${session} on task ${task} from the task's owner follows.`;
  const named =
    kind === "cloud"
      ? `cloud session ${session} on task ${task}; name it with --session ${session} on every lodge session command`
      : `session ${session} on task ${task}`;
  return `lodge: ${named}; the text below is from lodge, each part naming its writer.`;
}
// A cloud follow-up's line: the runner that sends it need not know the task.
export function followUpLine(session: string): string {
  if (!isWorkItemId("r", session)) throw new Error("lodge line: malformed session ID");
  return `lodge: a message for cloud session ${session} from the task's owner follows.`;
}
// Any of lodge's token kinds: a session token, a machine token, or one still to come.
const TOKEN_SHAPED = /lodge[a-z]*_[A-Za-z0-9_-]{8,}/gu;
// The text with each of the given tokens and anything token-shaped as `[token]`.
export function withoutTokens(text: string, tokens: readonly (string | null)[]): string {
  let scrubbed = text;
  for (const token of tokens) if (token) scrubbed = scrubbed.split(token).join("[token]");
  return scrubbed.replace(TOKEN_SHAPED, "[token]");
}
// An agent's standard error, or its own failure message, as one bounded line with no token in it;
// null when nothing is left. An agent that no longer holds its session's token passes null;
// lodge's tokens are all token-shaped.
export function failureText(raw: string, token: string | null): string | null {
  const text = withoutTokens(oneLine(plain(raw)), [token])
    .trim()
    .slice(0, REASON_LIMIT)
    .replace(/[\uD800-\uDBFF]$/u, "");
  return text === "" ? null : text;
}
// A failed agent's standard error as its reason, or the runner's `silent` when it wrote nothing.
export function errorsReason(raw: string): EndReason {
  const text = failureText(raw, null);
  return text === null ? { by: "runner", code: "silent" } : { by: "agent", text };
}
