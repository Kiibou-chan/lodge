import { type RawBuilder, sql } from "kysely";
import type { BriefPart } from "#app";
import { RUN_EVENTS } from "./run-events.ts";
import type { LodgeDatabase } from "./schema.ts";
import { TASK_EVENTS } from "./task-events.ts";

type Clause = (project: string, task: string) => RawBuilder<unknown>;
// The ID a task or run event is about; null for any other event, whose body may not be JSON.
const eventAbout = (kinds: readonly string[]) =>
  sql`case when kind in (${sql.join(kinds)})
    then json_extract(cast(body as text), '$.id') end`;
const taskEvents = (project: string, ids: RawBuilder<unknown>) =>
  sql`select seq from events where project = ${project}
    and ${eventAbout(Object.values(TASK_EVENTS))} in (${ids})`;
const artefactsOf = (project: string, task: string) =>
  sql`select id from artefacts where project = ${project} and task = ${task}`;
const runsOf = (project: string, task: string) =>
  sql`select id from runs where project = ${project} and task = ${task}`;
// For each part of a brief, the sequences of the events that changed it.
const PARTS: Record<BriefPart, Clause> = {
  task: (project, task) => taskEvents(project, sql`${task}`),
  parent: (project, task) =>
    taskEvents(
      project,
      sql`select json_extract(cast(body as text), '$.parent') from tasks
        where project = ${project} and id = ${task}`,
    ),
  children: (project, task) =>
    taskEvents(
      project,
      sql`select id from tasks where project = ${project}
        and json_extract(cast(body as text), '$.parent') = ${task}`,
    ),
  artefacts: (project, task) =>
    sql`select seq from artefacts where project = ${project} and task = ${task}`,
  decisions: (project, task) =>
    sql`select seq from files where project = ${project} and path like 'lodge/decisions/%'
      and instr(cast(body as text), ${task}) > 0`,
  threads: (project, task) =>
    sql`select seq from work_threads where project = ${project}
      and (about = ${task} or about in (${artefactsOf(project, task)})
        or about in (${runsOf(project, task)}))`,
  sessions: (project, task) =>
    sql`select seq from events where project = ${project}
      and ${eventAbout(RUN_EVENTS)} in (${runsOf(project, task)})`,
};
// The sequence of the last event that changed what the task's brief shows, part by part; 0 for
// a task the project does not hold. A decision counts when its text names the task.
export function lastEventOf(
  database: LodgeDatabase,
): (project: string, task: string) => Promise<number> {
  return async (project, task) => {
    const clauses = Object.values(PARTS).map((clause) => clause(project, task));
    const found = await sql<{ last: number | null }>`
      select max(seq) as last from (${sql.join(clauses, sql` union all `)})`.execute(database.db);
    return found.rows[0]?.last ?? 0;
  };
}
