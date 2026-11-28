import type { Selectable, Transaction } from "kysely";
import { decodeUtf8, encodeUtf8, workItemKind } from "#core";
import type { Tables } from "./schema.ts";

export const WORK_THREAD = "work-thread";
// The approval of a held work-thread message, which leaves the tree's head where it is.
export const WORK_APPROVED = "work-approved";
// The hold of a work-thread message and its decline, which leave the tree's head where it is too.
export const WORK_HELD = "work-held";
export const WORK_DECLINED = "work-declined";
// Whether a held message's ref is a work item or a stored work thread, so its hold is work-held.
export async function holdsWorkThread(
  tx: Transaction<Tables>,
  project: string,
  held: { readonly kind: string; readonly ref?: string },
): Promise<boolean> {
  if (held.kind !== "message" || held.ref === undefined) return false;
  if (workItemKind(held.ref) !== null) return true;
  const row = await tx
    .selectFrom("work_threads")
    .select("id")
    .where("project", "=", project)
    .where("id", "=", held.ref)
    .executeTakeFirst();
  return row !== undefined;
}
export interface WorkThreadBody {
  readonly id: string;
  readonly about: string;
  readonly text: string;
  readonly messages: number;
  readonly session?: string | null;
  readonly options?: readonly string[] | null;
}
export async function applyWorkThreadEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const change = JSON.parse(decodeUtf8(row.body)) as WorkThreadBody;
  const before = await tx
    .selectFrom("work_threads")
    .select(["cursors", "writers"])
    .where("project", "=", row.project)
    .where("id", "=", change.id)
    .executeTakeFirst();
  const cursors = (before ? (JSON.parse(before.cursors) as number[]) : []).slice(
      0,
      change.messages,
    ),
    writers = (before ? (JSON.parse(before.writers) as (string | null)[]) : []).slice(
      0,
      change.messages,
    );
  while (cursors.length < change.messages) cursors.push(row.seq);
  while (writers.length < change.messages) writers.push(change.session ?? null);
  const values = {
    about: change.about,
    body: encodeUtf8(change.text),
    seq: row.seq,
    cursors: JSON.stringify(cursors),
    writers: JSON.stringify(writers),
  };
  await tx
    .insertInto("work_threads")
    .values({
      project: row.project,
      id: change.id,
      ...values,
      session: change.session ?? null,
      options: change.options ? JSON.stringify(change.options) : null,
    })
    .onConflict((c) => c.columns(["project", "id"]).doUpdateSet(values))
    .execute();
}
