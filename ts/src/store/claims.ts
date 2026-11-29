import { actorText, type Claims, type Clock, NotFound, stampOf, type Writer } from "#app";
import { type ClaimCheck, decodeUtf8 } from "#core";
import { appendEvents, json } from "./events.ts";
import { touchHead } from "./read-tree.ts";
import type { LodgeDatabase } from "./schema.ts";
import {
  CLAIM_CHECKED,
  PROCESS_SET,
  type ProcessSetBody,
  WITHDRAWN_REASON,
} from "./workflow-events.ts";

export class SqliteClaims implements Claims {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  // The store sets the check's at and withdraws checks under reversed settings; 0 is the defaults.
  async record(
    project: string,
    writer: Writer,
    check: Omit<ClaimCheck, "seq">,
  ): Promise<ClaimCheck> {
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
      const changes = await tx
        .selectFrom("events")
        .select("body")
        .where("project", "=", project)
        .where("kind", "=", PROCESS_SET)
        .where("seq", ">", check.settings)
        .execute();
      const withdrawn = changes.some((row) =>
        (JSON.parse(decodeUtf8(row.body)) as ProcessSetBody).withdrawnSettings?.includes(
          check.settings,
        ),
      );
      const recorded: Omit<ClaimCheck, "seq"> = {
        ...check,
        ...(withdrawn ? { outcome: "unknown", reason: WITHDRAWN_REASON } : {}),
        withdrawn,
        at,
      };
      const seq = await appendEvents(tx, project, actorText(writer), at, [
        { kind: CLAIM_CHECKED, path: null, body: json(recorded), message: null },
      ]);
      return { ...recorded, seq };
    });
  }
  async of(project: string, task: string): Promise<readonly ClaimCheck[]> {
    const rows = await this.database.db
      .selectFrom("claim_checks")
      .select(["seq", "body"])
      .where("project", "=", project)
      .where("task", "=", task)
      .orderBy("seq", "asc")
      .execute();
    return rows.map((row) => ({
      ...(JSON.parse(decodeUtf8(row.body)) as Omit<ClaimCheck, "seq">),
      seq: row.seq,
    }));
  }
}
