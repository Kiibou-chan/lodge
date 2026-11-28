import type { Selectable, Transaction } from "kysely";
import { changedRun, type Run, type RunChange, type RunStart } from "#app";
import { decodeUtf8, encodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

// Agent sessions are stored as runs; session-started and session-ended are the page's sign-in.
const STARTED = "run-started",
  REPORTED = "run-reported",
  ENDED = "run-ended";
export const RUN_EVENTS: readonly string[] = [STARTED, REPORTED, ENDED];
export function runEventKind(change: RunStart | RunChange): string {
  if (change.change === "started") return STARTED;
  return change.change === "ended" ? ENDED : REPORTED;
}
export async function runRow(
  tx: Transaction<Tables>,
  project: string,
  id: string,
): Promise<Run | undefined> {
  const row = await tx
    .selectFrom("runs")
    .select("body")
    .where("project", "=", project)
    .where("id", "=", id)
    .executeTakeFirst();
  return row ? storedRun(row.body) : undefined;
}
// A stored run; one stored before runs carried endReason, place, or stamp reads it as null.
export function storedRun(body: Uint8Array): Run {
  const run = JSON.parse(decodeUtf8(body)) as Omit<Run, "endReason" | "place" | "stamp"> &
    Partial<Run>;
  return {
    ...run,
    endReason: run.endReason ?? null,
    place: run.place ?? null,
    stamp: run.stamp ?? null,
  };
}
export async function applyRunEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const {
    session: _session,
    step: _step,
    entry: _entry,
    ...change
  } = JSON.parse(decodeUtf8(row.body)) as (RunStart | RunChange) & {
    session?: string;
    step?: string | null;
    entry?: number | null;
  };
  if (runEventKind(change) !== row.kind)
    throw new Error(`a ${row.kind} event holds a ${change.change} change`);
  const before = await runRow(tx, row.project, change.id);
  const run = changedRun(before, change, row.at, row.actor);
  const body = encodeUtf8(JSON.stringify(run));
  await tx
    .insertInto("runs")
    .values({ project: row.project, id: run.id, task: run.task, created: row.seq, body })
    .onConflict((c) => c.columns(["project", "id"]).doUpdateSet({ body }))
    .execute();
}
