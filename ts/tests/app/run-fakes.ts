import {
  type AgentToken,
  actorText,
  changedRun,
  heartbeatDue,
  NotFound,
  type Run,
  type RunChange,
  type RunEvent,
  type RunStart,
  type Runs,
  runRefusal,
  stampedChange,
  taskError,
  type Writer,
} from "#app";

export class MemoryRuns implements Runs {
  // Each change as its event body holds it: a report stamped with its run's step and entry.
  readonly changes: {
    project: string;
    actor: string;
    change: RunStart | ReturnType<typeof stampedChange> | RunChange;
  }[] = [];
  readonly tokens: { token: AgentToken; hash: string }[] = [];
  readonly revoked: string[] = [];
  private readonly held = new Map<string, Map<string, Run>>([["work", new Map()]]);
  private of(project: string): Map<string, Run> {
    const runs = this.held.get(project);
    if (!runs) throw new NotFound(`no project named ${project}`);
    return runs;
  }
  // Whether a run of that ID in any project has ended.
  hasEnded(id: string): boolean {
    return [...this.held.values()].some((runs) => runs.get(id)?.ended);
  }
  async history(project: string, task: string): Promise<readonly RunEvent[]> {
    const ids = new Set(
      [...this.of(project).values()].filter((r) => r.task === task).map((r) => r.id),
    );
    return this.changes.flatMap((row, index) => {
      const c = row.change;
      if (row.project !== project || !ids.has(c.id)) return [];
      return [
        {
          seq: index + 1,
          at: c.change === "started" ? "2026-10-29T09:30:00+01:00" : "2026-10-29T09:31:00+01:00",
          run: c.id,
          change: c.change,
          step: "step" in c ? c.step : null,
          entry: "entry" in c ? c.entry : null,
          claudeSession: c.change === "usage" ? c.claudeSession : null,
          usage: c.change === "usage" ? c.usage : null,
        },
      ];
    });
  }
  async runs(project: string): Promise<readonly Run[]> {
    return [...this.of(project).values()];
  }
  async start(
    project: string,
    actor: Writer,
    start: RunStart,
    credential: { readonly token: AgentToken; readonly hash: string },
  ): Promise<Run> {
    const runs = this.of(project);
    const refusal = runRefusal(runs.get(start.id), start);
    if (refusal) throw taskError(refusal);
    const run = changedRun(undefined, start, "2026-10-29T09:30:00+01:00", actorText(actor));
    runs.set(run.id, run);
    this.tokens.push(credential);
    this.changes.push({ project, actor: actorText(actor), change: start });
    return run;
  }
  async change(project: string, actor: Writer, change: RunChange): Promise<Run> {
    const runs = this.of(project);
    const before = runs.get(change.id);
    const refusal = runRefusal(before, change);
    if (refusal) throw taskError(refusal);
    if (before && change.change === "heartbeat" && !heartbeatDue(before, change.epochMs))
      return before;
    const run = changedRun(before, change, "2026-10-29T09:31:00+01:00", actorText(actor));
    runs.set(run.id, run);
    if (change.change === "ended") this.revoked.push(run.token);
    const body = before ? stampedChange(before, change) : change;
    this.changes.push({ project, actor: actorText(actor), change: body });
    return run;
  }
}
