import type { Selectable, Transaction } from "kysely";
import type { Placement, StartsSetting } from "#app";
import { decodeUtf8, encodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

export const PLACED = "run-placed",
  STARTED = "run-placement-started",
  RELAYED = "run-relayed";
export const PLACEMENT_EVENTS: readonly string[] = [PLACED, STARTED, RELAYED];
export type Row = Selectable<Tables["placements"]>;

export function placementOf(row: Pick<Row, "body">): Placement {
  return JSON.parse(decodeUtf8(row.body)) as Placement;
}
export async function stored(
  tx: Transaction<Tables>,
  project: string,
  session: string,
): Promise<Placement | undefined> {
  const row = await tx
    .selectFrom("placements")
    .select("body")
    .where("project", "=", project)
    .where("session", "=", session)
    .executeTakeFirst();
  return row ? placementOf(row) : undefined;
}
async function write(tx: Transaction<Tables>, project: string, seq: number, p: Placement) {
  const body = encodeUtf8(JSON.stringify(p));
  const { session, machine, root, thread, cloud } = p;
  await tx
    .insertInto("placements")
    .values({ project, session, machine, root, thread, cloud, created: seq, body })
    .onConflict((c) => c.columns(["project", "session"]).doUpdateSet({ cloud, body }))
    .execute();
}
export async function applyPlacementEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const body = JSON.parse(decodeUtf8(row.body));
  if (row.kind === PLACED) return write(tx, row.project, row.seq, body as Placement);
  const before = await stored(tx, row.project, body.session);
  if (!before) throw new Error(`a ${row.kind} event names no placement ${body.session}`);
  const after =
    row.kind === STARTED
      ? { ...before, mode: body.mode, cloud: body.cloud }
      : { ...before, relayed: Math.max(before.relayed, body.upTo) };
  await write(tx, row.project, row.seq, after);
}
export const STARTS_SETTING = "run-starts-setting";
export async function applyStartsSettingEvent(
  tx: Transaction<Tables>,
  row: Selectable<Tables["events"]>,
): Promise<void> {
  const { value } = JSON.parse(decodeUtf8(row.body)) as { value: StartsSetting };
  await tx
    .insertInto("starts_settings")
    .values({ project: row.project, value, seq: row.seq })
    .onConflict((c) => c.column("project").doUpdateSet({ value, seq: row.seq }))
    .execute();
}
