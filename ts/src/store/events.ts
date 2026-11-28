import type { Selectable, Transaction } from "kysely";
import { decodeUtf8, encodeUtf8 } from "#core";
import { applyAccountEvent } from "./account-events.ts";
import { ACT_EVENTS } from "./act-events.ts";
import { ARTEFACT_UPLOADED, applyArtefactEvent } from "./artefact-events.ts";
import {
  applyPlacementEvent,
  applyStartsSettingEvent,
  PLACEMENT_EVENTS,
  STARTS_SETTING,
} from "./placement-events.ts";
import { applyRunEvent, RUN_EVENTS } from "./run-events.ts";
import type { LodgeDatabase, Tables } from "./schema.ts";
import { applyStartItemEvent, START_ITEM_EVENTS } from "./start-item-events.ts";
import { applyTaskEvent, TASK_EVENTS } from "./task-events.ts";
import {
  applyWorkThreadEvent,
  WORK_APPROVED,
  WORK_DECLINED,
  WORK_HELD,
  WORK_THREAD,
} from "./work-thread-events.ts";
import { WORKFLOW_EVENTS, WORKFLOW_TABLES } from "./workflow-events.ts";

interface NewEvent {
  readonly kind: string;
  readonly path: string | null;
  readonly body: Uint8Array;
  readonly message: string | null;
}
export function json(value: unknown): Uint8Array {
  return encodeUtf8(JSON.stringify(value));
}
export async function appendEvents(
  tx: Transaction<Tables>,
  project: string,
  actor: string,
  at: string,
  events: readonly NewEvent[],
): Promise<number> {
  let seq = 0;
  for (const event of events) {
    const row = await tx
      .insertInto("events")
      .values({
        ...event,
        message: event.message === null ? null : encodeUtf8(event.message),
        project,
        actor,
        at,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    await applyEvent(tx, row);
    seq = row.seq;
  }
  return seq;
}
type Apply = (tx: Transaction<Tables>, row: Selectable<Tables["events"]>) => Promise<void>;
// Work-item kinds leave heads.rev alone, so a work-item write never rejects a record publish.
// Each exact kind names its apply function; a new kind joins with one entry.
const WORK_ITEM_EVENTS: ReadonlyMap<string, Apply> = new Map([
  ...Object.values(TASK_EVENTS).map((kind): [string, Apply] => [kind, applyTaskEvent]),
  [WORK_THREAD, applyWorkThreadEvent],
  [WORK_HELD, insertHeld],
  [WORK_APPROVED, (tx, row) => settleHold(tx, row, "approved")],
  [WORK_DECLINED, (tx, row) => settleHold(tx, row, "declined")],
  ...RUN_EVENTS.map((kind): [string, Apply] => [kind, applyRunEvent]),
  [ARTEFACT_UPLOADED, applyArtefactEvent],
  ...PLACEMENT_EVENTS.map((kind): [string, Apply] => [kind, applyPlacementEvent]),
  [STARTS_SETTING, applyStartsSettingEvent],
  ...START_ITEM_EVENTS.map((kind): [string, Apply] => [kind, applyStartItemEvent]),
  ...ACT_EVENTS,
  ...WORKFLOW_EVENTS,
]);
async function insertHeld(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const { person } = JSON.parse(decodeUtf8(row.body)) as { person: string };
  await tx
    .insertInto("held")
    .values({
      seq: row.seq,
      project: row.project,
      person,
      at: row.at,
      body: row.body,
      state: "open",
    })
    .execute();
}
async function settleHold(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
  state: "approved" | "declined",
): Promise<void> {
  const { held } = JSON.parse(decodeUtf8(row.body)) as { held: number };
  const result = await tx
    .updateTable("held")
    .set({ state })
    .where("seq", "=", held)
    .where("project", "=", row.project)
    .where("state", "=", "open")
    .executeTakeFirst();
  if (result.numUpdatedRows !== 1n) throw new Error(`nothing is held under number ${held}`);
}
async function applyEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const workItem = WORK_ITEM_EVENTS.get(row.kind);
  if (workItem) return workItem(tx, row);
  const { project, seq } = row;
  switch (row.kind) {
    case "project": {
      const body = JSON.parse(decodeUtf8(row.body)) as { settings?: unknown };
      await tx
        .insertInto("project_settings")
        .values({ id: project, body: json(body.settings ?? {}), seq })
        .onConflict((c) => c.column("id").doUpdateSet({ body: json(body.settings ?? {}), seq }))
        .execute();
      await tx
        .insertInto("heads")
        .values({ project, rev: seq })
        .onConflict((c) => c.column("project").doUpdateSet({ rev: seq }))
        .execute();
      break;
    }
    case "member": {
      const { person, role } = JSON.parse(decodeUtf8(row.body)) as { person: string; role: string };
      await tx
        .insertInto("members")
        .values({ project, person, role })
        .onConflict((c) => c.columns(["project", "person"]).doUpdateSet({ role }))
        .execute();
      break;
    }
    case "export-target":
      break;
    case "file":
      if (row.path === null) throw new Error("a file event needs a path");
      await tx
        .insertInto("files")
        .values({ project, path: row.path, body: row.body, seq })
        .onConflict((c) => c.columns(["project", "path"]).doUpdateSet({ body: row.body, seq }))
        .execute();
      break;
    case "held":
      await insertHeld(tx, row);
      break;
    case "approved":
    case "declined":
      await settleHold(tx, row, row.kind);
      break;
    default:
      if (!(await applyAccountEvent(tx, row))) throw new Error(`unknown event kind: ${row.kind}`);
  }
  if (row.kind !== "project")
    await tx.updateTable("heads").set({ rev: seq }).where("project", "=", project).execute();
}
export async function rebuild(database: LodgeDatabase): Promise<void> {
  await database.db.transaction().execute(async (tx) => {
    for (const table of [
      "setup",
      "setup_codes",
      "passkeys",
      "sessions",
      "tokens",
      "machine_codes",
      "machines",
      "server_values",
      "project_settings",
    ] as const)
      await tx.deleteFrom(table).execute();
    await tx.deleteFrom("held").execute();
    await tx.deleteFrom("heads").execute();
    await tx.deleteFrom("files").execute();
    await tx.deleteFrom("members").execute();
    await tx.deleteFrom("tasks").execute();
    await tx.deleteFrom("work_threads").execute();
    await tx.deleteFrom("runs").execute();
    await tx.deleteFrom("artefacts").execute();
    await tx.deleteFrom("placements").execute();
    await tx.deleteFrom("starts_settings").execute();
    await tx.deleteFrom("start_items").execute();
    for (const table of WORKFLOW_TABLES) await tx.deleteFrom(table).execute();
    const events = await tx.selectFrom("events").selectAll().orderBy("seq", "asc").execute();
    for (const event of events) await applyEvent(tx, event);
  });
}
