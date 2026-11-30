import type { Usage } from "#core";
import type { AgentToken } from "./accounts.ts";
import { Conflict, Forbidden, NotFound } from "./errors.ts";
import type { Actor, Clock, IdSource, Writer } from "./ports.ts";
import type { Run, RunChange, RunPlace, RunStamp, RunStart, RunStep } from "./run-model.ts";
import { mayRecordSession } from "./session-rules.ts";
import type { Tasks } from "./tasks.ts";
import type { Positions } from "./workflow-ports.ts";
import { mintUnused } from "./writes.ts";

// A session's token, minted by the caller for the session's ID and task; secret is shown once.
export interface SessionCredential {
  readonly token: AgentToken;
  readonly hash: string;
  readonly secret: string;
}
// A run event as recorded, including old reports with no workflow stamp.
export interface RunEvent {
  readonly seq: number;
  readonly at: string;
  readonly run: string;
  readonly change: RunStart["change"] | RunChange["change"];
  readonly step: string | null;
  readonly entry: number | null;
  readonly claudeSession: string | null;
  readonly usage: Usage | "unknown" | null;
}
export interface Runs {
  // Events of the task's runs in seq order, without writing.
  history(project: string, task: string): Promise<readonly RunEvent[]>;
  // Every session of the project in the order of start; NotFound when there is no project.
  runs(project: string): Promise<readonly Run[]>;
  // Record the start and issue its token in one write; refuse a missing or done task.
  start(
    project: string,
    actor: Writer,
    start: RunStart,
    credential: { readonly token: AgentToken; readonly hash: string },
  ): Promise<Run>;
  // Refuse the change with taskError, or record it as actor and answer the session after it;
  // a heartbeat within a minute of the last is not recorded; an end revokes the token.
  change(project: string, actor: Writer, change: RunChange): Promise<Run>;
}
// Record a session's run as actor under a fresh r- ID and issue its token in the same write; place
// is null for a plain run, and stamp the step and entry its events are credited to.
export async function recordRun(
  at: {
    readonly port: Runs;
    readonly ids: IdSource;
    readonly project: string;
    readonly actor: Writer;
  },
  task: string,
  agent: string,
  mint: (session: string, task: string) => SessionCredential,
  placed: { readonly place: RunPlace | null; readonly stamp: RunStamp | null },
): Promise<{ readonly session: Run; readonly secret: string }> {
  const taken = new Set((await at.port.runs(at.project)).map((run) => run.id));
  const id = mintUnused(at.ids, "r", taken);
  const { token, hash, secret } = mint(id, task);
  const start: RunStart = { change: "started", id, task, agent, token: token.id, ...placed };
  return { session: await at.port.start(at.project, at.actor, start, { token, hash }), secret };
}
// The task's step and entry now, the stamp of a plain run started on it; null with no step.
export async function stampFor(
  positions: Pick<Positions, "of"> | null,
  project: string,
  task: string,
): Promise<RunStamp | null> {
  const at = positions === null ? null : await positions.of(project, task);
  return at === null ? null : { step: at.step, entry: at.entry };
}
export class ProjectRuns {
  constructor(
    private readonly port: Runs,
    private readonly tasks: Tasks,
    private readonly ids: IdSource,
    private readonly clock: Clock,
    private readonly project: string,
    private readonly actor: Actor,
    // Where the task stands in its workflow, for the stamp of a session recorded by hand.
    private readonly positions: Pick<Positions, "of"> | null = null,
  ) {}
  async start(
    task: string,
    agent: string,
    mint: (session: string, task: string) => SessionCredential,
  ): Promise<{ readonly session: Run; readonly token: string }> {
    const found = (await this.tasks.tasks(this.project)).find((t) => t.id === task);
    if (!found) throw new NotFound(`no task named ${task}`);
    if (found.state === "done") throw new Conflict(`${task} is done; reopen it first`);
    if (!mayRecordSession(this.actor, found, agent))
      throw new Forbidden("a session token may not start a session");
    const { session, secret } = await recordRun(
      { port: this.port, ids: this.ids, project: this.project, actor: this.actor },
      task,
      agent,
      mint,
      { place: null, stamp: await stampFor(this.positions, this.project, task) },
    );
    return { session, token: secret };
  }
  private async report(change: RunChange): Promise<Run> {
    const session = this.actor.kind === "agent" ? this.actor.session : null;
    if (session !== null && session.id !== change.id)
      throw new Forbidden(`this token reports on session ${session.id} only`);
    return this.port.change(this.project, this.actor, change);
  }
  steps(id: string, steps: readonly RunStep[]): Promise<Run> {
    return this.report({ change: "steps", id, steps });
  }
  status(id: string, status: string): Promise<Run> {
    return this.report({ change: "status", id, status });
  }
  heartbeat(id: string): Promise<Run> {
    return this.report({ change: "heartbeat", id, epochMs: this.clock.now().epochMs });
  }
  usage(id: string, claudeSession: string | null, usage: Usage | "unknown"): Promise<Run> {
    return this.report({ change: "usage", id, claudeSession, usage });
  }
  end(id: string, claudeSession: string | null = null): Promise<Run> {
    return this.report({ change: "ended", id, claudeSession });
  }
  async show(id: string): Promise<Run> {
    const run = (await this.port.runs(this.project)).find((r) => r.id === id);
    if (!run) throw new NotFound(`no session named ${id}`);
    return run;
  }
  async list(task: string | null): Promise<readonly Run[]> {
    const runs = await this.port.runs(this.project);
    return task === null ? runs : runs.filter((run) => run.task === task);
  }
}
