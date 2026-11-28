import type { Selectable, Transaction } from "kysely";
import type { StartClose, StartItem } from "#app";
import { decodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

export const WAITING = "run-start-waiting",
  FLAGGED = "run-start-flagged",
  CLOSED = "run-start-closed";
export const START_ITEM_EVENTS: readonly string[] = [WAITING, FLAGGED, CLOSED];
// The actor of a start item the server writes, and of a close no actor asked for.
export const ACTOR = "server";
// An item written before step runs has no step and role, and reads both as null.
export type Opened = Omit<StartItem, "id" | "kind" | "at" | "step" | "role"> &
  Partial<Pick<StartItem, "step" | "role">>;
export interface Closed {
  readonly item: number;
  readonly how: StartClose;
}
export async function applyStartItemEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  if (row.kind === CLOSED) {
    const { item, how } = JSON.parse(decodeUtf8(row.body)) as Closed;
    const result = await tx
      .updateTable("start_items")
      .set({ state: how })
      .where("project", "=", row.project)
      .where("id", "=", item)
      .where("state", "=", "open")
      .executeTakeFirst();
    if (result.numUpdatedRows !== 1n) throw new Error(`no open start item ${item}`);
    return;
  }
  const opened = JSON.parse(decodeUtf8(row.body)) as Opened;
  await tx
    .insertInto("start_items")
    .values({
      project: row.project,
      id: row.seq,
      kind: row.kind === FLAGGED ? "started" : "start",
      task: opened.task,
      agent: opened.agent,
      starter: opened.starter,
      root: opened.root,
      session: opened.session,
      reason: opened.reason,
      person: opened.person,
      at: row.at,
      state: "open",
      step: opened.step ?? null,
      role: opened.role ?? null,
    })
    .execute();
}
