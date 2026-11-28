import { sql } from "kysely";
import type { LodgeDatabase } from "./schema.ts";
import { TASK_EVENTS } from "./task-events.ts";

// The sequence of the last event of a task, of its children, or of a work thread about either;
// 0 for a task the project does not hold.
export function lastEventOf(
  database: LodgeDatabase,
): (project: string, task: string) => Promise<number> {
  const kinds = Object.values(TASK_EVENTS);
  return async (project, task) => {
    const found = await sql<{ last: number | null }>`
      with family(id) as (
        select id from tasks where project = ${project}
          and (id = ${task} or json_extract(cast(body as text), '$.parent') = ${task}))
      select max(seq) as last from (
        select seq from events where project = ${project}
          and kind in (${sql.join(kinds)})
          and json_extract(cast(body as text), '$.id') in (select id from family)
        union all
        select seq from work_threads where project = ${project}
          and about in (select id from family))`.execute(database.db);
    return found.rows[0]?.last ?? 0;
  };
}
