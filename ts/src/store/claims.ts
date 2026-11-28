import { actorText, type Claims, type Clock, NotFound, stampOf, type Writer } from "#app";
import { type ClaimCheck, decodeUtf8 } from "#core";
import { appendEvents, json } from "./events.ts";
import { hasProject } from "./runs.ts";
import type { LodgeDatabase } from "./schema.ts";
import { CLAIM_CHECKED } from "./workflow-events.ts";

export class SqliteClaims implements Claims {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  // The store sets the check's at; a new check is never withdrawn.
  async record(project: string, writer: Writer, check: ClaimCheck): Promise<void> {
    await this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      const at = stampOf(this.clock.now());
      const body = json({ ...check, withdrawn: false, at });
      await appendEvents(tx, project, actorText(writer), at, [
        { kind: CLAIM_CHECKED, path: null, body, message: null },
      ]);
    });
  }
  async of(project: string, task: string): Promise<readonly (ClaimCheck & { seq: number })[]> {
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
