import type { Selectable } from "kysely";
import {
  type Actor,
  actorText,
  type Clock,
  Conflict,
  NotFound,
  type StartClose,
  type StartFields,
  type StartItem,
  type StartItems,
  type StartRequest,
  stampOf,
  startFields,
} from "#app";
import { type AgentKind, decodeUtf8 } from "#core";
import { appendEvents, json } from "./events.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { ACTOR, CLOSED, type Closed, FLAGGED, type Opened, WAITING } from "./start-item-events.ts";
import { taskRow } from "./task-events.ts";

function item(row: Selectable<Tables["start_items"]> & { source: Uint8Array }): StartItem {
  const { entry } = JSON.parse(decodeUtf8(row.source)) as StartItem;
  return {
    id: String(row.id),
    kind: row.kind === "started" ? "started" : "start",
    task: row.task,
    agent: row.agent as AgentKind,
    starter: row.starter,
    root: row.root,
    session: row.session,
    reason: row.reason === "no-runner" || row.reason === "held" ? row.reason : null,
    person: row.person,
    at: row.at,
    step: row.step,
    role: row.role,
    ...(entry === undefined ? {} : { entry }),
  };
}
export class SqliteStartItems implements StartItems {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  private async opened(project: string, kind: string, given: StartFields): Promise<string> {
    const fields = startFields(kind === FLAGGED ? "started" : "start", given);
    const at = stampOf(this.clock.now());
    return this.database.db.transaction().execute(async (tx) => {
      const head = await tx
        .selectFrom("heads")
        .select("project")
        .where("project", "=", project)
        .executeTakeFirst();
      if (!head) throw new NotFound(`no project named ${project}`);
      const task = await taskRow(tx, project, fields.task);
      if (!task) throw new NotFound(`no task named ${fields.task}`);
      if (task.assignee === null)
        throw new Conflict(`${fields.task} has no assignee to answer a start on it`);
      const opened: Opened = { ...fields, person: task.assignee };
      const seq = await appendEvents(tx, project, ACTOR, at, [
        { kind, path: null, body: json(opened), message: null },
      ]);
      return String(seq);
    });
  }
  wait(project: string, start: StartRequest): Promise<string> {
    return this.opened(project, WAITING, { ...start, session: null });
  }
  flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
    step: Pick<StartFields, "step" | "role"> = {},
  ): Promise<string> {
    const fields = { task, agent, starter, root, session, reason: null, ...step };
    return this.opened(project, FLAGGED, fields);
  }
  async close(project: string, id: string, how: StartClose, by?: Actor): Promise<boolean> {
    if (!/^[1-9][0-9]{0,15}$/u.test(id)) return false;
    const at = stampOf(this.clock.now());
    return this.database.db.transaction().execute(async (tx) => {
      const open = await tx
        .selectFrom("start_items")
        .select("id")
        .where("project", "=", project)
        .where("id", "=", Number(id))
        .where("state", "=", "open")
        .executeTakeFirst();
      if (!open) return false;
      const closed: Closed = { item: open.id, how };
      await appendEvents(tx, project, by ? actorText(by) : ACTOR, at, [
        { kind: CLOSED, path: null, body: json(closed), message: null },
      ]);
      return true;
    });
  }
  async dismissed(project: string, task: string, step: string, entry: number): Promise<boolean> {
    const rows = await this.database.db
      .selectFrom("start_items")
      .innerJoin("events", (join) =>
        join
          .onRef("events.project", "=", "start_items.project")
          .onRef("events.seq", "=", "start_items.id"),
      )
      .select("events.body as source")
      .where("start_items.project", "=", project)
      .where("start_items.task", "=", task)
      .where("start_items.step", "=", step)
      .where("start_items.state", "=", "dismissed")
      .where("start_items.kind", "=", "start")
      .execute();
    return rows.some((row) => (JSON.parse(decodeUtf8(row.source)) as Opened).entry === entry);
  }
  private async rows(project: string, starter: string | null): Promise<readonly StartItem[]> {
    let query = this.database.db
      .selectFrom("start_items")
      .innerJoin("events", (join) =>
        join
          .onRef("events.project", "=", "start_items.project")
          .onRef("events.seq", "=", "start_items.id"),
      )
      .selectAll("start_items")
      .select("events.body as source")
      .where("start_items.project", "=", project)
      .where("state", "=", "open");
    if (starter !== null) query = query.where("starter", "=", starter);
    return (await query.orderBy("id", "asc").execute()).map(item);
  }
  open(project: string): Promise<readonly StartItem[]> {
    return this.rows(project, null);
  }
  byStarter(project: string, starter: string): Promise<readonly StartItem[]> {
    return this.rows(project, starter);
  }
}
