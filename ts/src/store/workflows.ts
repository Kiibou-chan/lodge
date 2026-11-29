import type { Transaction } from "kysely";
import {
  type ActStamp,
  actorText,
  type Clock,
  LodgeError,
  NotFound,
  stampOf,
  type Workflows,
  type Writer,
} from "#app";
import {
  END_STEP,
  type StepPosition,
  type StoredWorkflow,
  type Task,
  type TaskKind,
  TaskState,
  type Workflow,
} from "#core";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import {
  afterMove,
  appendStep,
  appendWorkflow,
  branchPlan,
  hasStep,
  own,
  placeTask,
  positionRow,
  skippedBefore,
  stamped,
  workflowRow,
} from "./step-writes.ts";
import { taskOf } from "./task-events.ts";
import { writeTaskChange } from "./tasks.ts";
import { storedWorkflow } from "./workflow-events.ts";

type Tx = Transaction<Tables>;
type Map = Readonly<Record<string, string>>;
function adoptionStep(workflow: Workflow, map: Map, task: Task): string {
  const first = workflow.steps[0]?.name ?? END_STEP;
  const step = task.state === TaskState.DONE ? END_STEP : (own(map, task.step) ?? first);
  if (step === END_STEP && task.state !== TaskState.DONE)
    throw new LodgeError(`the map sends ${task.step} to done; an open task is placed at a step`);
  if (!hasStep(workflow, step))
    throw new LodgeError(`the map sends ${task.step} to ${step}, which is no step`);
  return step;
}
function remappedStep(
  old: Workflow,
  workflow: Workflow,
  map: Map,
  task: Task,
  before: StepPosition | null,
): string | null {
  if (
    !before ||
    !old.steps.some((s) => s.name === before.step) ||
    workflow.steps.some((s) => s.name === before.step)
  )
    return null;
  const to = own(map, before.step);
  if (to === undefined)
    throw new LodgeError(`the map names no step for ${before.step}, which holds ${task.id}`);
  if (!hasStep(workflow, to))
    throw new LodgeError(`the map sends ${before.step} to ${to}, which is no step`);
  return to;
}
async function tasksOfKind(tx: Tx, project: string, kind: TaskKind): Promise<Task[]> {
  const rows = await tx
    .selectFrom("tasks")
    .select("body")
    .where("project", "=", project)
    .orderBy("created", "asc")
    .execute();
  return rows.map((row) => taskOf(row.body)).filter((task) => task.kind === kind);
}
export class SqliteWorkflows implements Workflows {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  async current(project: string, kind: TaskKind): Promise<StoredWorkflow | null> {
    return this.database.db.transaction().execute((tx) => workflowRow(tx, project, kind));
  }
  async preview(project: string, workflow: Workflow, map: Map): Promise<void> {
    await this.database.db.transaction().execute(async (tx) => {
      const old = await workflowRow(tx, project, workflow.kind);
      for (const task of await tasksOfKind(tx, project, workflow.kind)) {
        if (old === null) adoptionStep(workflow, map, task);
        else
          remappedStep(old.workflow, workflow, map, task, await positionRow(tx, project, task.id));
      }
    });
  }
  async history(project: string, kind: TaskKind): Promise<readonly StoredWorkflow[]> {
    const rows = await this.database.db
      .selectFrom("workflows")
      .select(["seq", "body"])
      .where("project", "=", project)
      .where("kind", "=", kind)
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => storedWorkflow(project, row));
  }
  // Adoption places every task of the kind by map from its free-text step; a change moves the
  // tasks at a removed step by map.
  async set(
    project: string,
    writer: Writer,
    text: string,
    workflow: Workflow,
    map: Map,
    stamp: ActStamp | null,
  ): Promise<StoredWorkflow | "already"> {
    const first = workflow.steps[0];
    if (!first) throw new LodgeError("a workflow needs at least one step");
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const at = stampOf(this.clock.now());
      if ((await stamped(tx, project, writer, at, stamp, null)) === "already") return "already";
      const old = await workflowRow(tx, project, workflow.kind);
      await appendWorkflow(tx, project, writer, at, text, workflow);
      const tasks = await tasksOfKind(tx, project, workflow.kind);
      if (old === null) await this.adopt(tx, project, writer, workflow, map, tasks);
      else await this.remap(tx, project, writer, old.workflow, workflow, map, tasks);
      const stored = await workflowRow(tx, project, workflow.kind);
      if (!stored) throw new Error(`the ${workflow.kind} workflow was not recorded`);
      return stored;
    });
  }
  async adoptMany(
    project: string,
    writer: Writer,
    documents: readonly { readonly text: string; readonly workflow: Workflow }[],
    map: Map,
    stamp: ActStamp | null,
  ): Promise<readonly StoredWorkflow[] | "already"> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const at = stampOf(this.clock.now());
      if ((await stamped(tx, project, writer, at, stamp, null)) === "already") return "already";
      const result: StoredWorkflow[] = [];
      for (const { text, workflow } of documents) {
        if (await workflowRow(tx, project, workflow.kind))
          throw new LodgeError(
            `the ${workflow.kind} workflow is already adopted; use lodge workflow set`,
          );
        await appendWorkflow(tx, project, writer, at, text, workflow);
        await this.adopt(
          tx,
          project,
          writer,
          workflow,
          map,
          await tasksOfKind(tx, project, workflow.kind),
        );
        const stored = await workflowRow(tx, project, workflow.kind);
        if (!stored) throw new Error("the workflow was not recorded");
        result.push(stored);
      }
      return result;
    });
  }
  private async adopt(
    tx: Tx,
    project: string,
    writer: Writer,
    workflow: Workflow,
    map: Map,
    tasks: Task[],
  ) {
    for (const task of tasks) {
      const step = adoptionStep(workflow, map, task);
      await placeTask(tx, project, writer, this.clock, task, workflow, step);
    }
  }
  private async remap(
    tx: Tx,
    project: string,
    writer: Writer,
    old: Workflow,
    workflow: Workflow,
    map: Map,
    tasks: Task[],
  ) {
    for (const task of tasks) {
      const before = await positionRow(tx, project, task.id);
      const to = remappedStep(old, workflow, map, task, before);
      if (to === null || !before) continue;
      const at = stampOf(this.clock.now());
      const after = afterMove(before, to, at);
      const move = {
        task: task.id,
        from: before.step,
        to,
        entry: after.entry,
        basis: "reported",
        by: actorText(writer),
        reason: null,
        skipped: skippedBefore(workflow, to, before.entries),
        relayed: null,
        claims: [],
        rests: [],
        reverses: null,
        at,
      } as const;
      await appendStep(tx, project, writer, at, { move, before, after });
      await branchPlan(tx, project, task, this.clock);
      if (to === END_STEP)
        await writeTaskChange(
          tx,
          project,
          writer,
          { change: "done", id: task.id },
          this.clock,
          false,
        );
    }
  }
}
