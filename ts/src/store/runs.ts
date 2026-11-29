import type { Transaction } from "kysely";
import {
  type AgentToken,
  actorText,
  type Clock,
  Conflict,
  Forbidden,
  heartbeatDue,
  NotFound,
  type Run,
  type RunChange,
  type RunStart,
  type Runs,
  runRefusal,
  stampedChange,
  stampOf,
  taskError,
  type Writer,
} from "#app";
import { issueTokenIn, revokeTokenIn, tokenLiveIn } from "./accounts.ts";
import { appendEvents, json } from "./events.ts";
import { runEventKind, runRow, storedRun } from "./run-events.ts";
import { runHistory } from "./run-history.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { positionRow } from "./step-writes.ts";
import { taskRow } from "./task-events.ts";
import { eventBody } from "./tasks.ts";

export async function hasProject(tx: Transaction<Tables>, project: string): Promise<boolean> {
  const head = await tx
    .selectFrom("heads")
    .select("project")
    .where("project", "=", project)
    .executeTakeFirst();
  return head !== undefined;
}
export class SqliteRuns implements Runs {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  history(project: string, task: string) {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      return runHistory(tx, project, task);
    });
  }
  async runs(project: string): Promise<readonly Run[]> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      const rows = await tx
        .selectFrom("runs")
        .select("body")
        .where("project", "=", project)
        .orderBy("created", "asc")
        .execute();
      return rows.map((row) => storedRun(row.body));
    });
  }
  private async record(
    tx: Transaction<Tables>,
    project: string,
    actor: Writer,
    at: string,
    change: RunStart | RunChange,
    before?: Run,
  ): Promise<Run> {
    const body = before && change.change !== "started" ? stampedChange(before, change) : change;
    await appendEvents(tx, project, actorText(actor), at, [
      {
        kind: runEventKind(change),
        path: null,
        body: json(eventBody(actor, body)),
        message: null,
      },
    ]);
    const run = await runRow(tx, project, change.id);
    if (!run) throw new Error(`session ${change.id} was not recorded`);
    return run;
  }
  async start(
    project: string,
    actor: Writer,
    start: RunStart,
    credential: { readonly token: AgentToken; readonly hash: string },
  ): Promise<Run> {
    const at = stampOf(this.clock.now());
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      const task = await taskRow(tx, project, start.task);
      if (!task) throw new NotFound(`no task named ${start.task}`);
      if (task.state === "done") throw new Conflict(`${task.id} is done; reopen it first`);
      // Check Lodge's expected entry under the same transaction as the run and token writes.
      if (actor.kind === "lodge" && start.place) {
        const position = await positionRow(tx, project, start.task);
        if (position?.step !== start.place.step || position?.entry !== start.place.entry)
          throw new Conflict("the task has moved since this start was offered; dismiss it");
      }
      const refusal = runRefusal(await runRow(tx, project, start.id), start);
      if (refusal) throw taskError(refusal);
      const minter = credential.token.mintedBy;
      if (minter !== null && !(await tokenLiveIn(tx, minter)))
        throw new Forbidden("the token that starts this session was revoked");
      await issueTokenIn(tx, at, credential.token, credential.hash);
      return this.record(tx, project, actor, at, start);
    });
  }
  async change(project: string, actor: Writer, change: RunChange): Promise<Run> {
    const at = stampOf(this.clock.now());
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      const before = await runRow(tx, project, change.id);
      const refusal = runRefusal(before, change);
      if (refusal) throw taskError(refusal);
      if (before && change.change === "heartbeat" && !heartbeatDue(before, change.epochMs))
        return before;
      const run = await this.record(tx, project, actor, at, change, before);
      if (change.change === "ended") await revokeTokenIn(tx, at, run.token);
      return run;
    });
  }
}
