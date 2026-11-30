import type { Transaction } from "kysely";
import type { ActStamp } from "#app";
import { appendEvents, json } from "./events.ts";
import type { Tables } from "./schema.ts";

// Append the stamp's event, with the effect it carries, in tx when the act's row is at its from
// state; else write nothing.
export async function stampAct(
  tx: Transaction<Tables>,
  project: string,
  by: string,
  at: string,
  stamp: ActStamp,
  reason: string | null,
): Promise<"done" | "already"> {
  const row = await tx
    .selectFrom("held")
    .select("state")
    .where("project", "=", project)
    .where("seq", "=", stamp.seq)
    .executeTakeFirst();
  if (row?.state !== stamp.from) return "already";
  const body = json({
    held: stamp.seq,
    from: stamp.from,
    by: stamp.by,
    reason,
    ...(stamp.effect === undefined ? {} : { effect: stamp.effect }),
  });
  await appendEvents(tx, project, by, at, [{ kind: stamp.event, path: null, body, message: null }]);
  return "done";
}
