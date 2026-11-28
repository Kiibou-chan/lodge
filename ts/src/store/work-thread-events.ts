import type { Selectable, Transaction } from "kysely";
import { decodeUtf8, encodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

export const WORK_THREAD = "work-thread";
export interface WorkThreadBody {
  readonly id: string;
  readonly about: string;
  readonly text: string;
}
export async function applyWorkThreadEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<boolean> {
  if (row.kind !== WORK_THREAD) return false;
  const { id, about, text } = JSON.parse(decodeUtf8(row.body)) as WorkThreadBody;
  const body = encodeUtf8(text);
  await tx
    .insertInto("work_threads")
    .values({ project: row.project, id, about, body, seq: row.seq })
    .onConflict((c) => c.columns(["project", "id"]).doUpdateSet({ about, body, seq: row.seq }))
    .execute();
  return true;
}
