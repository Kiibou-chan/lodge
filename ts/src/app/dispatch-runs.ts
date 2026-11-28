import type { AgentKind } from "#core";
import { type Actor, type IdSource, person } from "./ports.ts";
import type { Runs, SessionCredential } from "./runs.ts";
import { mintUnused } from "./writes.ts";

// Record a launched session's run under a fresh r- ID and issue its token in one write; the token
// of a cloud session, which carries none, is revoked at once and its secret is null.
export type StartRun = (
  project: string,
  task: string,
  agent: AgentKind,
  actor: Actor,
  options: { readonly token: boolean },
) => Promise<{ readonly session: string; readonly secret: string | null }>;
// End the session's run, which revokes its token; by null is lodge itself.
export type EndRun = (project: string, session: string, by: Actor | null) => Promise<void>;
// The session's run as an actor: its role, task, and whether it has ended; null for none.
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
// Runs for launches, recorded through the Runs port directly: the launch rules decide them, so
// the session-token rule of ProjectRuns.start is not asked.
export function launchRuns(deps: LaunchRunsDeps): {
  readonly startRun: StartRun;
  readonly endRun: EndRun;
  readonly runOf: RunOf;
} {
  return {
    async startRun(project, task, agent, actor, { token }) {
      const taken = new Set((await deps.runs.runs(project)).map((run) => run.id));
      const id = mintUnused(deps.ids, "r", taken);
      const credential = deps.mint(id, task);
      await deps.runs.start(
        project,
        actor,
        { change: "started", id, task, agent, token: credential.token.id },
        { token: credential.token, hash: credential.hash },
      );
      if (token) return { session: id, secret: credential.secret };
      await deps.revoke(credential.token.id);
      return { session: id, secret: null };
    },
    async endRun(project, session, by) {
      await deps.runs.change(project, by ?? LODGE, {
        change: "ended",
        id: session,
        claudeSession: null,
      });
    },
    async runOf(project, session) {
      const run = (await deps.runs.runs(project)).find((r) => r.id === session);
      return run ? { role: null, task: run.task, ended: run.ended !== null } : null;
    },
  };
}
