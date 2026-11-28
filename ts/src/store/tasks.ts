import type { Transaction } from "kysely";
import { type Actor, actorText, type Clock, NotFound, stampOf, type Tasks, taskError } from "#app";
import { decodeUtf8, isWorkItemId, type Task, type TaskChange, taskRefusal } from "#core";
import { appendEvents, json } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { TASK_EVENTS, taskRow } from "./task-events.ts";

async function projectTasks(tx: Transaction<Tables>, project: string): Promise<Task[]> {
  const rows = await tx
    .selectFrom("tasks")
    .select("body")
    .where("project", "=", project)
    .orderBy("created", "asc")
    .execute();
  return rows.map((row) => JSON.parse(decodeUtf8(row.body)) as Task);
}
// A change by a session names the session in its event.
export function eventBody<T extends object>(actor: Actor, change: T): T & { session?: string } {
  return actor.kind === "agent" && actor.session !== null
    ? { ...change, session: actor.session.id }
    : change;
}
export class SqliteTasks implements Tasks {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
    private readonly artefactExists: (project: string, id: string) => Promise<boolean> = async () =>
      true,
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
    const by = actorText(actor);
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
      const tasks = new Map((await projectTasks(tx, project)).map((task) => [task.id, task]));
      const members = await tx
        .selectFrom("members")
        .select("person")
        .where("project", "=", project)
        .execute();
      const refusal = taskRefusal(
        tasks,
        new Set(members.map((m) => m.person)),
        change,
        actor.kind === "person",
      );
      if (refusal) throw taskError(refusal);
      await appendEvents(tx, project, by, stampOf(this.clock.now()), [
        {
          kind: TASK_EVENTS[change.change],
          path: null,
          body: json(eventBody(actor, change)),
          message: null,
        },
      ]);
      const task = await taskRow(tx, project, change.id);
      if (!task) throw new Error(`task ${change.id} was not recorded`);
      return task;
    });
  }
}
