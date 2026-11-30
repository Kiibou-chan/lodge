import { type Kysely, sql } from "kysely";

// Everything the database holds about one project: each table's rows of it, by table.
export type Rows = Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;

// Copies of one project's rows, taken and put back. The server cannot take a record back or carry
// a project over a restart, so the prototype does both below it, in the database.
// biome-ignore lint/suspicious/noExplicitAny: the tables are found at run time, not by their types.
export function projectRows(database: Kysely<any>) {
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
      const rows: Record<string, readonly Record<string, unknown>[]> = {};
      for (const table of await tables())
        rows[table] = (
          await sql<
            Record<string, unknown>
          >`select * from ${sql.table(table)} where project = ${project}`.execute(database)
        ).rows;
      return rows;
    },
    // Replaces the project's rows with the copy, which may be another project's: every row then
    // belongs to this one.
    async put(project: string, rows: Rows) {
      // Found before the transaction, which holds the one connection.
      const all = await tables();
      await database.transaction().execute(async (step) => {
        for (const table of all) {
          await sql`delete from ${sql.table(table)} where project = ${project}`.execute(step);
          for (const row of rows[table] ?? [])
            await step
              .insertInto(table)
              .values({ ...row, project })
              .execute();
        }
      });
    },
  };
}
export type ProjectRows = ReturnType<typeof projectRows>;
