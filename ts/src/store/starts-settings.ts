import { type Clock, NotFound, type StartsSetting, type StartsSettings, stampOf } from "#app";
import { appendEvents, json } from "./events.ts";
import { STARTS_SETTING } from "./placement-events.ts";
import { hasProject } from "./runs.ts";
import type { LodgeDatabase } from "./schema.ts";

export class SqliteStartsSettings implements StartsSettings {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  async get(project: string): Promise<StartsSetting> {
    const row = await this.database.db
      .selectFrom("starts_settings")
      .select("value")
      .where("project", "=", project)
      .executeTakeFirst();
    return row?.value === "held" ? "held" : "at-once";
  }
  async set(project: string, value: StartsSetting): Promise<void> {
    await this.database.db.transaction().execute(async (tx) => {
      if (!(await hasProject(tx, project))) throw new NotFound(`no project named ${project}`);
      await appendEvents(tx, project, "server", stampOf(this.clock.now()), [
        { kind: STARTS_SETTING, path: null, body: json({ value }), message: null },
      ]);
    });
  }
}
