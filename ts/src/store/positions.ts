import { sql, type Transaction } from "kysely";
import {
  type ActStamp,
  actorText,
  type Clock,
  Conflict,
  LODGE,
  LodgeError,
  NotFound,
  type Positions,
  stampOf,
  type Writer,
} from "#app";
import { decodeUtf8, END_STEP, type StepMove, type StepPosition, type TaskChange } from "#core";
import type { PlaceReader } from "./artefacts.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import {
  afterMove,
  appendStep,
  hasStep,
  placeTask,
  positionRow,
  stamped,
  workflowRow,
} from "./step-writes.ts";
import { type AfterTaskChange, writeTaskChange } from "./tasks.ts";
import { STEP_MOVED, STEP_PLACED, type StepBody } from "./workflow-events.ts";

type Tx = Transaction<Tables>;
type SeqMove = StepMove & { readonly seq: number };
async function stepEvents(tx: Tx | LodgeDatabase["db"], project: string, task: string) {
  const rows = await tx
    .selectFrom("events")
    .select(["seq", "body"])
    .where("project", "=", project)
    .where("kind", "in", [STEP_PLACED, STEP_MOVED])
    .where(sql<string>`json_extract(cast(body as text), '$.move.task')`, "=", task)
    .orderBy("seq", "asc")
    .execute();
  return rows.map((row) => ({ seq: row.seq, ...(JSON.parse(decodeUtf8(row.body)) as StepBody) }));
}
// A task's step and entry, and the seq of the step event that put it there; null with no step.
export const taskPlace: PlaceReader = async (tx, project, task) => {
  const position = await positionRow(tx, project, task);
  const last = (await stepEvents(tx, project, task)).at(-1);
  return position && last ? { step: position.step, entry: position.entry, seq: last.seq } : null;
};
// The one task change a move carries: done into the end step, a reopen out of it, else none.
function taskChangeProblem(move: StepMove, task: TaskChange | null): string | null {
  const expected = move.to === END_STEP ? "done" : move.from === END_STEP ? "reopened" : null;
  if ((task?.change ?? null) === expected && (task === null || task.id === move.task)) return null;
  if (expected === "done") return "a move to done marks the task done in the same write";
  if (expected === "reopened") return "a move from done reopens the task in the same write";
  return "a move between steps changes nothing else on the task";
}
// A new task on an adopted kind is placed at its workflow's first step by lodge.
export function placeOnCreate(clock: Clock): AfterTaskChange {
  return async (tx, project, _writer, change, task) => {
    if (change.change !== "created") return;
    const stored = await workflowRow(tx, project, task.kind);
    const first = stored?.workflow.steps[0];
    if (!stored || !first || (await positionRow(tx, project, task.id))) return;
    await placeTask(tx, project, LODGE, clock, task, stored.workflow, first.name);
  };
}
export class SqlitePositions implements Positions {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  async of(project: string, task: string): Promise<StepPosition | null> {
    return this.database.db.transaction().execute((tx) => positionRow(tx, project, task));
  }
  async all(project: string): Promise<readonly StepPosition[]> {
    const rows = await this.database.db
      .selectFrom("step_positions")
      .select("body")
      .where("project", "=", project)
      .orderBy("task", "asc")
      .execute();
    return rows.map((row) => JSON.parse(decodeUtf8(row.body)) as StepPosition);
  }
  async moves(project: string, task: string): Promise<readonly SeqMove[]> {
    return (await stepEvents(this.database.db, project, task)).map((e) => ({
      ...e.move,
      seq: e.seq,
    }));
  }
  // The store sets the move's entry, by, at, reverses, and relayed (the stamp's act); from must be the task's step now.
  async move(
    project: string,
    writer: Writer,
    move: StepMove,
    task: TaskChange | null,
    stamp: ActStamp | null,
  ): Promise<StepPosition | "already"> {
    const problem = taskChangeProblem(move, task);
    if (problem) throw new LodgeError(problem);
    return this.write(project, writer, stamp, null, async (tx, at) => {
      const before = await positionRow(tx, project, move.task);
      if (!before) throw new NotFound(`${move.task} has no step`);
      if (before.step !== move.from)
        throw new Conflict(`${move.task} is at ${before.step}, not ${move.from}`);
      const stored = await workflowRow(tx, project, before.kind);
      if (!stored || !hasStep(stored.workflow, move.to))
        throw new LodgeError(`the ${before.kind} workflow has no step named ${move.to}`);
      const after = afterMove(before, move.to, at);
      const relayed = stamp?.seq ?? null;
      const by = actorText(writer);
      const written = { ...move, entry: after.entry, by, relayed, reverses: null, at };
      await appendStep(tx, project, writer, at, { move: written, before, after });
      if (task) await writeTaskChange(tx, project, writer, task, this.clock, stamp !== null);
      return after;
    });
  }
  async restore(
    project: string,
    writer: Writer,
    move: number,
    reason: string,
    stamp: ActStamp | null,
  ): Promise<StepPosition | "already"> {
    return this.write(project, writer, stamp, reason, async (tx, at) => {
      const reversed = await stepEvent(tx, project, move);
      if (reversed.before === null) throw new LodgeError(`move ${move} is a placement`);
      if (reversed.move.reverses !== null) throw new LodgeError(`move ${move} is a reversal`);
      const task = reversed.move.task;
      const last = (await stepEvents(tx, project, task)).at(-1);
      if (last?.seq !== move) throw new Conflict(`${task} has moved since move ${move}`);
      if (await windowClosed(tx, project, task, move))
        throw new Conflict("no longer reversible: send it back instead");
      const restored = reversed.before;
      const stored = await workflowRow(tx, project, reversed.after.kind);
      if (!stored || stored.version > move)
        throw new Conflict(`the ${reversed.after.kind} workflow changed since move ${move}`);
      if (!hasStep(stored.workflow, restored.step))
        throw new Conflict(
          `the ${reversed.after.kind} workflow has no step named ${restored.step}`,
        );
      const written: StepMove = {
        ...reversed.move,
        from: reversed.after.step,
        to: restored.step,
        entry: restored.entry,
        by: actorText(writer),
        reason,
        skipped: [],
        relayed: null,
        claims: [],
        rests: [],
        reverses: move,
        at,
      };
      await appendStep(tx, project, writer, at, {
        move: written,
        before: reversed.after,
        after: restored,
      });
      const change = undoneTask(task, reversed.after.step, restored.step, reason);
      if (change) await writeTaskChange(tx, project, writer, change, this.clock, false);
      return restored;
    });
  }
  private async write(
    project: string,
    writer: Writer,
    stamp: ActStamp | null,
    reason: string | null,
    effect: (tx: Tx, at: string) => Promise<StepPosition>,
  ): Promise<StepPosition | "already"> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const at = stampOf(this.clock.now());
      if ((await stamped(tx, project, writer, at, stamp, reason)) === "already") return "already";
      return effect(tx, at);
    });
  }
}
async function stepEvent(tx: Tx, project: string, seq: number) {
  const row = await tx
    .selectFrom("events")
    .select("body")
    .where("project", "=", project)
    .where("seq", "=", seq)
    .where("kind", "in", [STEP_PLACED, STEP_MOVED])
    .executeTakeFirst();
  if (!row) throw new NotFound(`no move ${seq}`);
  return JSON.parse(decodeUtf8(row.body)) as StepBody;
}
// The task change that keeps Task.state with the restored step.
function undoneTask(task: string, from: string, to: string, reason: string): TaskChange | null {
  if (from === to) return null;
  if (to === END_STEP) return { change: "done", id: task };
  if (from === END_STEP)
    return { change: "reopened", id: task, reason, where: "reversal", when: null };
  return null;
}

// Repeat the read-side window check under the restore write's transaction.
async function windowClosed(tx: Tx, project: string, task: string, move: number) {
  const run = await tx
    .selectFrom("runs")
    .select("id")
    .where("project", "=", project)
    .where("task", "=", task)
    .where("created", ">", move)
    .executeTakeFirst();
  const upload = await tx
    .selectFrom("artefacts")
    .select("id")
    .where("project", "=", project)
    .where("task", "=", task)
    .where("seq", ">", move)
    .executeTakeFirst();
  if (run || upload) return true;
  const moves = await tx
    .selectFrom("events")
    .select("body")
    .where("project", "=", project)
    .where("kind", "=", STEP_MOVED)
    .where("seq", ">", move)
    .execute();
  return moves.some((row) =>
    (JSON.parse(decodeUtf8(row.body)) as StepBody).move.rests.includes(move),
  );
}
