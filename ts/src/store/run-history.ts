import type { Transaction } from "kysely";
import type { RunChange, RunEvent, RunStart } from "#app";
import { decodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

// Only events belonging to the task's runs in this project; stamps come from each event.
export async function runHistory(
  tx: Transaction<Tables>,
  project: string,
  task: string,
): Promise<readonly RunEvent[]> {
  const runs = await tx
    .selectFrom("runs")
    .select("id")
    .where("project", "=", project)
    .where("task", "=", task)
    .execute();
  const ids = new Set(runs.map((r) => r.id));
  if (ids.size === 0) return [];
  const rows = await tx
    .selectFrom("events")
    .select(["seq", "at", "body"])
    .where("project", "=", project)
    .where("kind", "in", ["run-started", "run-reported", "run-ended"])
    .orderBy("seq", "asc")
    .execute();
  return rows.flatMap((row) => {
    const body = JSON.parse(decodeUtf8(row.body)) as (RunStart | RunChange) & {
      step?: string | null;
      entry?: number | null;
    };
    if (!ids.has(body.id)) return [];
    return [
      {
        seq: row.seq,
        at: row.at,
        run: body.id,
        change: body.change,
        step: body.step ?? null,
        entry: body.entry ?? null,
        claudeSession: body.change === "usage" ? body.claudeSession : null,
        usage: body.change === "usage" ? body.usage : null,
      },
    ];
  });
}
