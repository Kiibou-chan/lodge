import type { Selectable } from "kysely";
import {
  type Clock,
  LodgeError,
  NotFound,
  type StartClose,
  type StartItem,
  type StartItems,
  stampOf,
} from "#app";
import { type AgentKind, isWorkItemId } from "#core";
import { appendEvents, json } from "./events.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { ACTOR, CLOSED, type Closed, FLAGGED, type Opened, WAITING } from "./start-item-events.ts";
import { taskRow } from "./task-events.ts";

function item(row: Selectable<Tables["start_items"]>): StartItem {
  return {
    id: String(row.id),
    kind: row.kind === "started" ? "started" : "start",
    task: row.task,
    agent: row.agent as AgentKind,
    starter: row.starter,
    root: row.root,
    session: row.session,
    reason: row.reason === "no-runner" || row.reason === "held" ? row.reason : null,
    at: row.at,
  };
}
export class SqliteStartItems implements StartItems {
  constructor(
    private readonly database: LodgeDatabase,
    private readonly clock: Clock,
  ) {}
  private async opened(project: string, kind: string, opened: Opened): Promise<string> {
    const { starter, root, session } = opened;
    if (
      !(isWorkItemId("r", starter) || (starter === "person" && kind === WAITING)) ||
      !isWorkItemId("k", root) ||
      !(session === null || isWorkItemId("r", session))
    )
      throw new LodgeError("a start item names its starter, root task, and session by their IDs");
    const at = stampOf(this.clock.now());
    return this.database.db.transaction().execute(async (tx) => {
      const head = await tx
        .selectFrom("heads")
        .select("project")
        .where("project", "=", project)
        .executeTakeFirst();
      if (!head) throw new NotFound(`no project named ${project}`);
      if (!(await taskRow(tx, project, opened.task)))
        throw new NotFound(`no task named ${opened.task}`);
      const seq = await appendEvents(tx, project, ACTOR, at, [
        { kind, path: null, body: json(opened), message: null },
      ]);
      return String(seq);
    });
  }
  wait(project: string, start: Omit<StartItem, "id" | "kind" | "session" | "at">): Promise<string> {
    return this.opened(project, WAITING, { ...start, session: null });
  }
  flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
  ): Promise<string> {
    return this.opened(project, FLAGGED, { task, agent, starter, root, session, reason: null });
  }
  async close(project: string, id: string, how: StartClose): Promise<boolean> {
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
      await appendEvents(tx, project, ACTOR, at, [
        { kind: CLOSED, path: null, body: json(closed), message: null },
      ]);
      return true;
    });
  }
  private async rows(project: string, starter: string | null): Promise<readonly StartItem[]> {
    let query = this.database.db
      .selectFrom("start_items")
      .selectAll()
      .where("project", "=", project)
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
