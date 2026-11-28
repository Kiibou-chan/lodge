import type { AgentToken } from "./accounts.ts";
import { Conflict, Forbidden, NotFound } from "./errors.ts";
import type { Actor, Clock, IdSource } from "./ports.ts";
import type { Run, RunChange, RunStart, RunStep, Usage } from "./run-model.ts";
import { mayRecordSession } from "./session-rules.ts";
import type { Tasks } from "./tasks.ts";
import { mintUnused } from "./writes.ts";

// A session's token, minted by the caller for the session's ID and task; secret is shown once.
export interface SessionCredential {
  readonly token: AgentToken;
  readonly hash: string;
  readonly secret: string;
}
export interface Runs {
  // Every session of the project in the order of start; NotFound when there is no project.
  runs(project: string): Promise<readonly Run[]>;
  // Record the start and issue its token in one write; refuse a missing or done task.
  start(
    project: string,
    actor: Actor,
    start: RunStart,
    credential: { readonly token: AgentToken; readonly hash: string },
  ): Promise<Run>;
  // Refuse the change with taskError, or record it as actor and answer the session after it;
  // a heartbeat within a minute of the last is not recorded; an end revokes the token.
  change(project: string, actor: Actor, change: RunChange): Promise<Run>;
}
export class ProjectRuns {
  constructor(
    private readonly port: Runs,
    private readonly tasks: Tasks,
    private readonly ids: IdSource,
    private readonly clock: Clock,
    private readonly project: string,
    private readonly actor: Actor,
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
    const taken = new Set((await this.port.runs(this.project)).map((run) => run.id));
    const id = mintUnused(this.ids, "r", taken);
    const { token, hash, secret } = mint(id, task);
    const start: RunStart = { change: "started", id, task, agent, token: token.id };
    return {
      session: await this.port.start(this.project, this.actor, start, { token, hash }),
      token: secret,
    };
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
