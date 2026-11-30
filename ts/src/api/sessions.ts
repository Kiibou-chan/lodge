import {
  type Actor,
  type AgentToken,
  type Lodge,
  mayReportOn,
  ProjectRuns,
  type RunStep,
  type SessionCredential,
  stampOf,
} from "#app";
import { CLOUD_ID, type TokenCounts, type Usage } from "#core";
import { type Args, isObject } from "./args.ts";
import { projectTokenOf } from "./auth.ts";
import { ApiError } from "./errors.ts";
import type { ApiOptions } from "./options.ts";
import { hashSecret, newSecret, tokenId } from "./tokens.ts";

export const SESSION_FIELDS: Readonly<Record<string, readonly string[]>> = {
  "session-start": ["task", "agent"],
  "session-steps": ["session", "steps"],
  "session-status": ["session", "status"],
  "session-heartbeat": ["session"],
  "session-usage": ["session", "claudeSession", "usage"],
  "session-end": ["session", "claudeSession"],
  "session-show": ["session"],
  "session-list": ["task"],
  "session-ask": ["by", "text", "options"],
  "session-messages": ["after"],
  "session-reply": ["claudeSession", "text"],
};
// session-end has its own, wider refusal for a project token: it ends no session lodge launched.
const REPORTS: readonly string[] = [
  "session-steps",
  "session-status",
  "session-heartbeat",
  "session-usage",
];
export function isSessionOperation(operation: string): boolean {
  return Object.hasOwn(SESSION_FIELDS, operation);
}
const STEP_KEYS = ["text", "state", "commit", "into"];
function steps(args: Args): readonly RunStep[] {
  const value = args.body["steps"];
  const optional = (v: unknown) => v === undefined || typeof v === "string";
  const step = (s: unknown) =>
    isObject(s) &&
    Object.keys(s).every((key) => STEP_KEYS.includes(key)) &&
    typeof s["text"] === "string" &&
    typeof s["state"] === "string" &&
    optional(s["commit"]) &&
    optional(s["into"]);
  if (!Array.isArray(value) || !value.every(step))
    args.fail("steps", "a list of { text, state, commit?, into? }");
  return (value as RunStep[]).map(({ text, state, commit, into }) => ({
    text,
    state,
    ...(commit === undefined ? {} : { commit }),
    ...(into === undefined ? {} : { into }),
  }));
}
const COUNTS = ["input", "output", "cacheRead", "cacheWrite"] as const;
function usage(args: Args): Usage | "unknown" {
  const value = args.body["usage"];
  if (value === "unknown") return "unknown";
  const counts = (c: unknown): c is TokenCounts =>
    isObject(c) &&
    Object.keys(c).length === COUNTS.length &&
    COUNTS.every((key) => typeof c[key] === "number");
  if (!isObject(value) || !Object.values(value).every(counts))
    args.fail("usage", '"unknown" or token counts by model');
  return Object.fromEntries(
    Object.entries(value as Usage).map(([model, c]) => [
      model,
      { input: c.input, output: c.output, cacheRead: c.cacheRead, cacheWrite: c.cacheWrite },
    ]),
  );
}
function offered(args: Args): readonly string[] {
  const value = args.body["options"] ?? [];
  if (!Array.isArray(value) || !value.every((o) => typeof o === "string"))
    args.fail("options", "a list of strings");
  return value as string[];
}
function after(args: Args): number {
  const value = args.body["after"] ?? 0;
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0)
    args.fail("after", "a whole number of at least 0");
  return value;
}
function cloudId(args: Args): string {
  const value = args.string("claudeSession");
  if (!CLOUD_ID.test(value))
    args.fail("claudeSession", "a cloud session ID, session_ and up to 64 letters and digits");
  return value;
}
// A cloud session's reply, which only its hook sends, with the project token its environment holds.
async function cloudReply(options: ApiOptions, args: Args, project: string, actor: Actor) {
  if (projectTokenOf(actor) === null)
    throw new ApiError(
      "forbidden",
      "only a cloud session's hook sends a session-reply, with its project token",
    );
  const reply = { claudeSession: cloudId(args), text: args.string("text") };
  const replied = await options.runners?.dispatch.cloudReply(project, reply);
  if (!replied)
    throw new ApiError(
      "not-found",
      "no live cloud session of this project has that Claude Code session ID",
    );
  return { session: replied.session };
}
// The session a call names: by its ID, or for usage from a cloud session's hook, by its cloud ID.
async function namedSession(options: ApiOptions, args: Args, project: string): Promise<string> {
  const named = args.operation === "session-usage" ? args.nullable("session") : null;
  if (named !== null || args.operation !== "session-usage") return named ?? args.string("session");
  const cloud = args.nullable("claudeSession");
  const placed = cloud === null ? null : await options.runners?.placements.ofCloud(project, cloud);
  if (!placed)
    throw new ApiError(
      "not-found",
      "no live cloud session of this project has that Claude Code session ID; name the session instead",
    );
  return placed.session;
}
// A session token: scoped to its project, task, and session, and listed on the page by its label.
export function minter(options: ApiOptions, project: string, mintedBy: string | null) {
  return (session: string, task: string): SessionCredential => {
    const secret = newSecret(options);
    const token: AgentToken = {
      id: tokenId(options.random(6)),
      project,
      role: null,
      label: `session ${session} on ${task}`,
      issued: stampOf(options.clock.now()),
      revoked: null,
      session: { id: session, task },
      mintedBy,
    };
    return { token, hash: hashSecret(secret), secret };
  };
}
export async function sessionOperation(
  options: ApiOptions,
  args: Args,
  project: string,
  actor: Actor,
  lodge: Lodge,
): Promise<unknown> {
  if (args.operation === "session-ask")
    return lodge.sessionAsk(args.string("by"), args.string("text"), offered(args));
  if (args.operation === "session-messages") return lodge.sessionMessages(after(args));
  if (args.operation === "session-reply") return cloudReply(options, args, project, actor);
  const runs = new ProjectRuns(
    options.runs,
    options.tasks,
    { entropy: () => options.random(8) },
    options.clock,
    project,
    actor,
    options.workflow?.positions ?? null,
  );
  if (args.operation === "session-start")
    return runs.start(
      args.string("task"),
      args.string("agent"),
      minter(options, project, projectTokenOf(actor)),
    );
  if (args.operation === "session-list") return runs.list(args.nullable("task"));
  const session = await namedSession(options, args, project);
  if (
    REPORTS.includes(args.operation) &&
    !mayReportOn(actor, (await options.runners?.placements.ofSession(project, session)) ?? null)
  )
    throw new ApiError(
      "forbidden",
      "a project token reports on a session lodge launched only while it runs in the cloud; a local session reports with its own token",
    );
  switch (args.operation) {
    case "session-steps":
      return runs.steps(session, steps(args));
    case "session-status":
      return runs.status(session, args.string("status"));
    case "session-heartbeat":
      return runs.heartbeat(session);
    case "session-usage":
      return runs.usage(session, args.nullable("claudeSession"), usage(args));
    case "session-end": {
      if (
        projectTokenOf(actor) !== null &&
        (await options.runners?.placements.ofSession(project, session))
      )
        throw new ApiError("forbidden", "a project token stops no session");
      const ended = await runs.end(session, args.nullable("claudeSession"));
      await options.runners?.dispatch.sessionEnded(project, session);
      return ended;
    }
    case "session-show":
      return runs.show(session);
    default:
      throw new ApiError("not-found", `no operation named ${args.operation}`);
  }
}
