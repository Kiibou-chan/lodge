import type { AgentKind, EndReason } from "#core";
import { type Actor, type IdSource, person } from "./ports.ts";
import type { RunPlace, RunStamp } from "./run-model.ts";
import { type Runs, recordRun, type SessionCredential } from "./runs.ts";

// Record a launched session's run under a fresh r- ID and issue its token in one write; the token
// of a cloud session, which carries none, is revoked at once and its secret is null. place is
// null for a plain run.
export type StartRun = (
  project: string,
  task: string,
  agent: AgentKind,
  actor: Actor,
  options: {
    readonly token: boolean;
    readonly place?: RunPlace | null;
    readonly stamp?: RunStamp | null;
  },
) => Promise<{ readonly session: string; readonly secret: string | null }>;
// End the session's run, which revokes its token; by null is lodge itself. reason is the agent's
// own words as one cleaned line, a runner code, or null.
export type EndRun = (
  project: string,
  session: string,
  by: Actor | null,
  reason?: EndReason | null,
) => Promise<void>;
// The session's run as an actor: its role, a step run's and null for a plain one, its task, and
// whether it has ended; null for none.
export type RunOf = (
  project: string,
  session: string,
) => Promise<{
  readonly role: string | null;
  readonly task: string;
  readonly ended: boolean;
} | null>;
export interface LaunchRunsDeps {
  readonly runs: Runs;
  readonly ids: IdSource;
  readonly mint: (session: string, task: string) => SessionCredential;
  // Revoke the token by its ID; false when there is none.
  readonly revoke: (token: string) => Promise<boolean>;
}
const LODGE = person("server");
// End the session's run by lodge, after a failure whose error is the one to answer.
export async function endQuietly(endRun: EndRun, project: string, session: string): Promise<void> {
  try {
    await endRun(project, session, null);
  } catch {
    // The caller throws the failure that came first.
  }
}
// Runs for launches, recorded through the Runs port directly: the launch rules decide them, so
// the session-token rule of ProjectRuns.start is not asked.
export function launchRuns(deps: LaunchRunsDeps): {
  readonly startRun: StartRun;
  readonly endRun: EndRun;
  readonly runOf: RunOf;
} {
  const endRun: EndRun = async (project, session, by, reason = null) => {
    await deps.runs.change(project, by ?? LODGE, {
      change: "ended",
      id: session,
      claudeSession: null,
      reason,
    });
  };
  return {
    async startRun(project, task, agent, actor, { token, place = null, stamp = null }) {
      const at = { port: deps.runs, ids: deps.ids, project, actor };
      const { session, secret } = await recordRun(at, task, agent, deps.mint, { place, stamp });
      if (token) return { session: session.id, secret };
      try {
        await deps.revoke(session.token);
      } catch (error) {
        await endQuietly(endRun, project, session.id);
        throw error;
      }
      return { session: session.id, secret: null };
    },
    endRun,
    async runOf(project, session) {
      const run = (await deps.runs.runs(project)).find((r) => r.id === session);
      return run
        ? { role: run.place?.role ?? null, task: run.task, ended: run.ended !== null }
        : null;
    },
  };
}
