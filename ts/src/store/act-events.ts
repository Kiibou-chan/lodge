import type { Selectable, Transaction } from "kysely";
import type { ActEffect, ActStamp, HeldAct, HeldState } from "#app";
import { decodeUtf8, encodeUtf8 } from "#core";
import type { Tables } from "./schema.ts";

export const ACT_HELD = "act-held";
const STATE_AFTER: Readonly<Record<ActStamp["event"], HeldState>> = {
  "act-applied": "flagged",
  "act-approved": "approved",
  "act-declined": "declined",
  "act-reversed": "reversed",
};
type Apply = (tx: Transaction<Tables>, row: Selectable<Tables["events"]>) => Promise<void>;

async function insertAct(tx: Transaction<Tables>, row: Selectable<Tables["events"]>) {
  const act = JSON.parse(decodeUtf8(row.body)) as HeldAct;
  await tx
    .insertInto("held")
    .values({
      seq: row.seq,
      project: row.project,
      person: act.person,
      at: row.at,
      body: row.body,
      state: "open",
    })
    .execute();
}
function settleAct(state: HeldState): Apply {
  return async (tx, row) => {
    const { held, from, effect } = JSON.parse(decodeUtf8(row.body)) as {
      held: number;
      from: string;
      effect?: ActEffect;
    };
    const stored = await tx
      .selectFrom("held")
      .select("body")
      .where("seq", "=", held)
      .where("project", "=", row.project)
      .executeTakeFirst();
    const body =
      effect === undefined || !stored
        ? undefined
        : encodeUtf8(
            JSON.stringify({ ...(JSON.parse(decodeUtf8(stored.body)) as HeldAct), effect }),
          );
    const result = await tx
      .updateTable("held")
      .set(body === undefined ? { state } : { state, body })
      .where("seq", "=", held)
      .where("project", "=", row.project)
      .where("state", "=", from)
      .executeTakeFirst();
    if (result.numUpdatedRows !== 1n) throw new Error(`no act at ${from} under number ${held}`);
  };
}
// The act kinds and their apply functions, for WORK_ITEM_EVENTS.
export const ACT_EVENTS: readonly (readonly [string, Apply])[] = [
  [ACT_HELD, insertAct],
  ...Object.entries(STATE_AFTER).map(([kind, state]): [string, Apply] => [kind, settleAct(state)]),
];
