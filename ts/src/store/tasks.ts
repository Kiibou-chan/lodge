import type { Transaction } from "kysely";
import {
  type Actor,
  actorText,
  type Clock,
  NotFound,
  stampOf,
  type Tasks,
  taskError,
  type Writer,
} from "#app";
import { isWorkItemId, type Task, type TaskChange, type TaskChanger, taskRefusal } from "#core";
import { appendEvents, json } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { TASK_EVENTS, taskOf, taskRow } from "./task-events.ts";

async function projectTasks(tx: Transaction<Tables>, project: string): Promise<Task[]> {
  const rows = await tx
    .selectFrom("tasks")
    .select("body")
    .where("project", "=", project)
    .orderBy("created", "asc")
    .execute();
  return rows.map((row) => taskOf(row.body));
}
// A change by a session names the session in its event.
export function eventBody<T extends object>(actor: Writer, change: T): T & { session?: string } {
  return actor.kind === "agent" && actor.session !== null
    ? { ...change, session: actor.session.id }
    : change;
}
function changerOf(writer: Writer, relayed: boolean): TaskChanger {
  if (writer.kind === "agent") return relayed ? "relayed" : "agent";
  return writer.kind;
}
// A task change run inside tx after the change was written, in the same transaction.
export type AfterTaskChange = (
  tx: Transaction<Tables>,
  project: string,
  writer: Writer,
  change: TaskChange,
  task: Task,
) => Promise<void>;
// Refuse the change with taskError, or append its event in tx and answer the task after it;
// relayed: an agent's act in a person's name. The project's head must be touched first.
export async function writeTaskChange(
  tx: Transaction<Tables>,
  project: string,
  writer: Writer,
  change: TaskChange,
  clock: Clock,
  relayed: boolean,
): Promise<Task> {
  const tasks = new Map((await projectTasks(tx, project)).map((task) => [task.id, task]));
  const members = await tx
    .selectFrom("members")
    .select("person")
    .where("project", "=", project)
    .execute();
  const people = new Set(members.map((m) => m.person));
  const refusal = taskRefusal(tasks, people, change, changerOf(writer, relayed));
  if (refusal) throw taskError(refusal);
  await appendEvents(tx, project, actorText(writer), stampOf(clock.now()), [
    {
      kind: TASK_EVENTS[change.change],
      path: null,
      body: json(eventBody(writer, change)),
      message: null,
    },
  ]);
  const task = await taskRow(tx, project, change.id);
  if (!task) throw new Error(`task ${change.id} was not recorded`);
  return task;
}
export class SqliteTasks implements Tasks {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
    private readonly artefactExists: (project: string, id: string) => Promise<boolean>,
    private readonly after: AfterTaskChange | null = null,
  ) {}
  async tasks(project: string): Promise<readonly Task[]> {
    return this.database.db.transaction().execute(async (tx) => {
      const head = await tx
        .selectFrom("heads")
        .select("project")
        .where("project", "=", project)
        .executeTakeFirst();
      if (!head) throw new NotFound(`no project named ${project}`);
      return projectTasks(tx, project);
    });
  }
  async creator(project: string, id: string): Promise<string | null> {
    const row = await this.database.db
      .selectFrom("tasks")
      .select("session")
      .where("project", "=", project)
      .where("id", "=", id)
      .executeTakeFirst();
    return row?.session ?? null;
  }
  async change(project: string, actor: Actor, change: TaskChange): Promise<Task> {
    const artefact =
      change.change === "created" || change.change === "built-from" ? change.builtFrom : null;
    if (
      artefact !== null &&
      isWorkItemId("a", artefact) &&
      !(await this.artefactExists(project, artefact))
    )
      throw new NotFound(`no artefact named ${artefact}`);
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const task = await writeTaskChange(tx, project, actor, change, this.clock, false);
      if (this.after) await this.after(tx, project, actor, change, task);
      return task;
    });
  }
}
