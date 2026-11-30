import { type RawBuilder, sql } from "kysely";
import type { BriefPart } from "#app";
import { ACT_EVENTS } from "./act-events.ts";
import { RUN_EVENTS } from "./run-events.ts";
import type { LodgeDatabase } from "./schema.ts";
import { TASK_EVENTS } from "./task-events.ts";
import { PROCESS_SET, STEP_MOVED, STEP_PLACED } from "./workflow-events.ts";

type Clause = (project: string, task: string) => RawBuilder<unknown>;
// Read JSON only for the named event kinds; other bodies may be plain text.
const eventField = (kinds: readonly string[], path: string) =>
  sql`case when kind in (${sql.join(kinds)})
    then json_extract(cast(body as text), ${path}) end`;
const eventAbout = (kinds: readonly string[]) => eventField(kinds, "$.id");
const parentOf = (project: string, task: string) =>
  sql`select json_extract(cast(body as text), '$.parent') from tasks
    where project = ${project} and id = ${task}`;
const stepsOf = (project: string, task: string) =>
  sql`select body from events where project = ${project}
    and ${eventField([STEP_PLACED, STEP_MOVED], "$.move.task")} = ${task}`;
const workflowEvents: Clause = (project, task) => sql`
  select seq from workflows where project = ${project}
    and kind in (select json_extract(cast(body as text), '$.kind') from tasks
      where project = ${project} and id = ${task})
  union all select seq from events where project = ${project}
    and ${eventField([STEP_PLACED, STEP_MOVED], "$.move.task")} = ${task}
  union all select seq from claim_checks where project = ${project} and task = ${task}
  union all select seq from events where project = ${project} and kind = ${PROCESS_SET}
  union all select seq from artefacts where project = ${project} and task in (${parentOf(project, task)})
  union all select seq from events where project = ${project}
    and ${eventField(
      ACT_EVENTS.map(([kind]) => kind),
      "$.held",
    )} in
      (select json_extract(cast(body as text), '$.move.relayed') from (${stepsOf(project, task)}))`;
const sessionEvents: Clause = (project, task) =>
  sql`select seq from events where project = ${project}
    and ${eventAbout(RUN_EVENTS)} in (${runsOf(project, task)})`;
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
  parent: (project, task) => taskEvents(project, parentOf(project, task)),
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
  sessions: sessionEvents,
  workflow: workflowEvents,
  // Flags use workflow/settings/position and run history; time itself writes no event.
  flags: (project, task) =>
    sql`${workflowEvents(project, task)} union all ${sessionEvents(project, task)}`,
};
// The sequence of the last event that changed what the task's brief shows, part by part; 0 for
// a task the project does not hold. A decision counts when its text names the task.
export function lastEventOf(
  database: LodgeDatabase,
): (project: string, task: string) => Promise<number> {
  return async (project, task) => {
    const clauses = Object.values(PARTS).map((clause) => clause(project, task));
    const found = await sql<{ last: number | null }>`
      select max(seq) as last from (${sql.join(clauses, sql` union all `)})
      where exists (select 1 from tasks where project = ${project} and id = ${task})`.execute(
      database.db,
    );
    return found.rows[0]?.last ?? 0;
  };
}
