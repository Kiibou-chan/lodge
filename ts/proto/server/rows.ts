import { type Kysely, sql } from "kysely";

// Everything the database holds about one project: each table's rows of it, by table.
export type Rows = Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;

// Copies of one project's rows, taken and put back. The server cannot take a record back or carry
// a project over a restart, so the prototype does both below it, in the database.
// biome-ignore lint/suspicious/noExplicitAny: the tables are found at run time, not by their types.
type ProjectDatabase = Kysely<any>;
export function projectRows(database: ProjectDatabase) {
  let found: readonly string[] | null = null;
  // The tables that keep their rows by project.
  const tables = async () => {
    found ??= (
      await sql<{ name: string }>`select m.name from sqlite_master m
        join pragma_table_info(m.name) c on c.name = 'project' where m.type = 'table'`.execute(
        database,
      )
    ).rows.map((row) => row.name);
    return found;
  };
  const take = async (project: string, all: readonly string[], from = database): Promise<Rows> => {
    const rows: Record<string, readonly Record<string, unknown>[]> = {};
    for (const table of all)
      rows[table] = (
        await sql<
          Record<string, unknown>
        >`select * from ${sql.table(table)} where project = ${project}`.execute(from)
      ).rows;
    return rows;
  };
  const replace = async (
    step: ProjectDatabase,
    project: string,
    all: readonly string[],
    rows: Rows,
  ) => {
    for (const table of all) {
      await sql`delete from ${sql.table(table)} where project = ${project}`.execute(step);
      for (const row of rows[table] ?? [])
        await step
          .insertInto(table)
          .values({ ...row, project })
          .execute();
    }
  };
  return {
    // Makes the database fit for both. Later runs number their events after every earlier
    // run's, so that rows carried over keep their numbers; and the server's rule that no event is
    // ever deleted is lifted, since a rewind deletes the ones it undoes.
    async prepare(firstEvent: number) {
      await sql`insert into sqlite_sequence(name, seq) values('events', ${firstEvent})`.execute(
        database,
      );
      await sql`drop trigger events_no_delete`.execute(database);
    },
    async take(project: string): Promise<Rows> {
      return take(project, await tables());
    },
    // Replaces the project's rows with the copy, which may be another project's.
    async put(project: string, rows: Rows) {
      const all = await tables();
      await database.transaction().execute((step) => replace(step, project, all, rows));
    },
    async move(from: string, to: string) {
      if (from === to) return;
      const all = await tables();
      await database.transaction().execute(async (step) => {
        const rows = await take(from, all, step);
        await replace(step, from, all, {});
        await replace(step, to, all, rows);
      });
    },
  };
}
export type ProjectRows = ReturnType<typeof projectRows>;
