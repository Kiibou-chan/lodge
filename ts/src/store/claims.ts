import { actorText, type Claims, type Clock, NotFound, stampOf, type Writer } from "#app";
import { type ClaimCheck, decodeUtf8 } from "#core";
import { appendEvents, json } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase } from "./schema.ts";
import { CLAIM_CHECKED, PROCESS_SET } from "./workflow-events.ts";

type Recorded = ClaimCheck & { readonly seq: number };

export class SqliteClaims implements Claims {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  // The store sets the check's at; a new check is never withdrawn; settings 0 is the defaults.
  async record(project: string, writer: Writer, check: ClaimCheck): Promise<Recorded> {
    return this.database.db.transaction().execute(async (tx) => {
      if (!(await touchHead(tx, project))) throw new NotFound(`no project named ${project}`);
      const task = await tx
        .selectFrom("tasks")
        .select("id")
        .where("project", "=", project)
        .where("id", "=", check.task)
        .executeTakeFirst();
      if (!task) throw new NotFound(`no task named ${check.task}`);
      const version =
        check.settings === 0 ||
        (await tx
          .selectFrom("events")
          .select("seq")
          .where("project", "=", project)
          .where("seq", "=", check.settings)
          .where("kind", "=", PROCESS_SET)
          .executeTakeFirst());
      if (!version) throw new NotFound(`no settings version ${check.settings}`);
      const at = stampOf(this.clock.now());
      const recorded = { ...check, withdrawn: false, at };
      const seq = await appendEvents(tx, project, actorText(writer), at, [
        { kind: CLAIM_CHECKED, path: null, body: json(recorded), message: null },
      ]);
      return { ...recorded, seq };
    });
  }
  async of(project: string, task: string): Promise<readonly Recorded[]> {
    const rows = await this.database.db
      .selectFrom("claim_checks")
      .select(["seq", "body"])
      .where("project", "=", project)
      .where("task", "=", task)
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => ({
      ...(JSON.parse(decodeUtf8(row.body)) as ClaimCheck),
      seq: row.seq,
    }));
  }
}
