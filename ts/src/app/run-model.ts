import { type EndReason, isRunnerEnd, REASON_LIMIT, type TaskRefusal } from "#core";

export interface TokenCounts {
  readonly input: number;
  readonly output: number;
  readonly cacheRead: number;
  readonly cacheWrite: number;
}
// Token counts by model name.
export type Usage = Readonly<Record<string, TokenCounts>>;
// A cloud session's reply: its hook has no lodge session, so lodge finds the session by the cloud
// ID it read at start, taken to be Claude Code's own session ID there.
export interface SessionReply {
  readonly claudeSession: string;
  readonly text: string;
}
// What a Claude Code hook reports on a session; the token travels beside it, never in it. Usage
// from a cloud session names no session, and lodge finds it by claudeSession.
export type SessionReport =
  | { readonly kind: "heartbeat"; readonly session: string }
  | { readonly kind: "end"; readonly session: string; readonly claudeSession: string | null }
  | { readonly kind: "status"; readonly session: string; readonly status: "stopped" }
  | {
      readonly kind: "usage";
      readonly session: string | null;
      readonly claudeSession: string | null;
      readonly usage: Usage | "unknown";
    }
  | ({ readonly kind: "reply" } & SessionReply);
export interface RunStep {
  readonly text: string;
  readonly state: string;
}
// The usage last reported for one Claude Code session of the run.
interface RunUsage {
  readonly claudeSession: string | null;
  readonly usage: Usage | "unknown";
  readonly at: string;
}
// An agent session on a task, stored as a run. Status, steps, and usage are what the session
// reported; nothing here is checked.
export interface Run {
  readonly id: string;
  readonly task: string;
  readonly agent: string;
  // The ID of the session's token.
  readonly token: string;
  readonly started: string;
  readonly by: string;
  readonly status: string | null;
  readonly steps: readonly RunStep[];
  readonly heartbeat: string | null;
  readonly heartbeatMs: number | null;
  readonly usage: readonly RunUsage[];
  readonly ended: { readonly by: string; readonly at: string } | null;
  // Why it ended, as its runner reported: the agent's own words or a runner code; null for none.
  readonly endReason: EndReason | null;
}
export interface RunStart {
  readonly change: "started";
  readonly id: string;
  readonly task: string;
  readonly agent: string;
  readonly token: string;
}
export type RunChange =
  | { readonly change: "steps"; readonly id: string; readonly steps: readonly RunStep[] }
  | { readonly change: "status"; readonly id: string; readonly status: string }
  | { readonly change: "heartbeat"; readonly id: string; readonly epochMs: number }
  | {
      readonly change: "usage";
      readonly id: string;
      readonly claudeSession: string | null;
      readonly usage: Usage | "unknown";
    }
  | {
      readonly change: "ended";
      readonly id: string;
      readonly claudeSession?: string | null;
      readonly reason?: EndReason | null;
    };
const HEARTBEAT_MS = 60_000;
const MAX_STEPS = 200;
const MAX_MODELS = 50;
const UNPRINTABLE = /[\p{Cc}\p{Zl}\p{Zp}]/u;

function refused(kind: TaskRefusal["kind"], message: string): TaskRefusal {
  return { kind, message };
}
function line(value: string, longest: number): boolean {
  return value.trim() !== "" && value.length <= longest && !UNPRINTABLE.test(value);
}
function count(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}
function usageRefusal(change: Extract<RunChange, { change: "usage" }>): TaskRefusal | null {
  if (change.claudeSession !== null && !line(change.claudeSession, 100))
    return refused("usage", "a Claude Code session ID is one line of at most 100 characters");
  if (change.usage === "unknown") return null;
  const models = Object.entries(change.usage);
  if (models.length > MAX_MODELS)
    return refused("usage", `usage names at most ${MAX_MODELS} models`);
  for (const [model, counts] of models) {
    if (!line(model, 100))
      return refused("usage", "a model name is one line of at most 100 characters");
    if (![counts.input, counts.output, counts.cacheRead, counts.cacheWrite].every(count))
      return refused("usage", `the token counts of ${model} are whole numbers of at least 0`);
  }
  return null;
}
function reportRefusal(change: RunChange): TaskRefusal | null {
  switch (change.change) {
    case "steps":
      if (change.steps.length > MAX_STEPS)
        return refused("usage", `a session reports at most ${MAX_STEPS} steps`);
      return change.steps.every((step) => line(step.text, 300) && line(step.state, 40))
        ? null
        : refused(
            "usage",
            "a step is one line of at most 300 characters with a state of one line of at most 40",
          );
    case "status":
      return line(change.status, 80)
        ? null
        : refused("usage", "a status is one line of at most 80 characters");
    case "usage":
      return usageRefusal(change);
    case "ended":
      return !change.reason ||
        (change.reason.by === "agent" && line(change.reason.text, REASON_LIMIT)) ||
        (change.reason.by === "runner" && isRunnerEnd(change.reason.code))
        ? null
        : refused(
            "usage",
            `a reason is the agent's one line of at most ${REASON_LIMIT} characters or a runner code`,
          );
    default:
      return null;
  }
}
export function runRefusal(run: Run | undefined, change: RunStart | RunChange): TaskRefusal | null {
  if (change.change === "started") {
    if (run) return refused("conflict", `a session already exists under ID ${change.id}`);
    return line(change.agent, 80)
      ? null
      : refused("usage", "a session's agent is one line of at most 80 characters");
  }
  if (!run) return refused("not-found", `no session named ${change.id}`);
  if (run.ended) return refused("conflict", `session ${run.id} has ended`);
  const first = run.usage[0]?.claudeSession ?? null;
  if (change.change === "ended" && change.claudeSession && first && change.claudeSession !== first)
    return refused(
      "conflict",
      `session ${run.id} is ended only from Claude Code session ${first}, the first to report`,
    );
  return reportRefusal(change);
}
function endReasonOf(reason: EndReason | null): EndReason | null {
  if (reason === null) return null;
  return reason.by === "agent"
    ? { by: "agent", text: reason.text }
    : { by: "runner", code: reason.code };
}
export function heartbeatDue(run: Pick<Run, "heartbeatMs">, epochMs: number): boolean {
  return run.heartbeatMs === null || epochMs - run.heartbeatMs >= HEARTBEAT_MS;
}
export function changedRun(
  before: Run | undefined,
  change: RunStart | RunChange,
  at: string,
  by: string,
): Run {
  if (change.change === "started") {
    const { id, task, agent, token } = change;
    return {
      id,
      task,
      agent,
      token,
      started: at,
      by,
      status: null,
      steps: [],
      heartbeat: null,
      heartbeatMs: null,
      usage: [],
      ended: null,
      endReason: null,
    };
  }
  if (!before) throw new Error(`no session named ${change.id}`);
  switch (change.change) {
    case "steps":
      return { ...before, steps: change.steps };
    case "status":
      return { ...before, status: change.status };
    case "heartbeat":
      return { ...before, heartbeat: at, heartbeatMs: change.epochMs };
    case "usage": {
      const { claudeSession, usage } = change;
      const known = before.usage.find((u) => u.claudeSession === claudeSession);
      if (!known) return { ...before, usage: [...before.usage, { claudeSession, usage, at }] };
      if (usage === "unknown" && known.usage !== "unknown") return before;
      const row = { claudeSession, usage, at };
      return { ...before, usage: before.usage.map((u) => (u === known ? row : u)) };
    }
    case "ended":
      return {
        ...before,
        ended: { by, at },
        endReason: endReasonOf(change.reason ?? null),
      };
  }
}
