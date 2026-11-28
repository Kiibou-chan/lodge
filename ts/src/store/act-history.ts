import type { ActHistory, ActStamp, HeldAct, HeldState } from "#app";
import { decodeUtf8 } from "#core";
import type { LodgeDatabase } from "./schema.ts";

const SETTLED = ["act-approved", "act-declined", "act-reversed"];
// Every act of project, with the moment of its act-applied and of the event that settled it.
export async function actHistoryOf(
  database: LodgeDatabase,
  project: string,
): Promise<readonly ActHistory[]> {
  const rows = await database.db
    .selectFrom("held")
    .selectAll()
    .where("project", "=", project)
    .orderBy("seq", "asc")
    .execute();
  const events = await database.db
    .selectFrom("events")
    .select(["kind", "body", "at"])
    .where("project", "=", project)
    .where("kind", "in", ["act-applied", ...SETTLED])
    .orderBy("seq", "asc")
    .execute();
  const applied = new Map<number, string>(),
    settled = new Map<number, { readonly at: string; readonly by: ActStamp["by"] }>();
  for (const event of events) {
    const { held, by } = JSON.parse(decodeUtf8(event.body)) as { held: number; by?: unknown };
    if (event.kind === "act-applied") applied.set(held, event.at);
    else settled.set(held, { at: event.at, by: by === "person" ? "person" : "agent" });
  }
  return rows.flatMap((row) => {
    const body = JSON.parse(decodeUtf8(row.body)) as { kind: string };
    if (body.kind !== "act") return [];
    return [
      {
        seq: row.seq,
        act: (body as HeldAct).act,
        person: row.person,
        state: row.state as HeldState,
        held: row.at,
        applied: applied.get(row.seq) ?? null,
        settled: settled.get(row.seq) ?? null,
      },
    ];
  });
}
