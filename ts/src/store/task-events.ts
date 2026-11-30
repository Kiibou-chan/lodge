import type { Selectable, Transaction } from "kysely";
import { changedTask, decodeUtf8, encodeUtf8, type Task, type TaskChange } from "#core";
import type { Tables } from "./schema.ts";

export const TASK_EVENTS: Readonly<Record<TaskChange["change"], string>> = {
  created: "task-created",
  assigned: "task-assigned",
  step: "task-step",
  "built-from": "task-built-from",
  done: "task-done",
  reopened: "task-reopened",
  branch: "task-branch",
};
// A task row's body; a row stored before branches existed reads branch null.
export function taskOf(body: Uint8Array): Task {
  return { branch: null, ...(JSON.parse(decodeUtf8(body)) as Omit<Task, "branch">) };
}
export async function taskRow(
  tx: Transaction<Tables>,
  project: string,
  id: string,
): Promise<Task | undefined> {
  const row = await tx
    .selectFrom("tasks")
    .select("body")
    .where("project", "=", project)
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? taskOf(row.body) : undefined;
}
export async function applyTaskEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const { session, ...change } = JSON.parse(decodeUtf8(row.body)) as TaskChange & {
    session?: string;
  };
  const before = await taskRow(tx, row.project, change.id);
  const body = encodeUtf8(JSON.stringify(changedTask(before, change, row.at, row.actor)));
  await tx
    .insertInto("tasks")
    .values({
      project: row.project,
      id: change.id,
      created: row.seq,
      body,
      session: session ?? null,
    })
    .onConflict((c) => c.columns(["project", "id"]).doUpdateSet({ body }))
    .execute();
}
