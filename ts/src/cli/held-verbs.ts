import type { HeldCount } from "#app";
import type { Call } from "./client.ts";
import type { VerbGroup } from "./verbs.ts";
import { verb } from "./verbs.ts";

export type HeldCommand = { readonly kind: "held"; readonly verb: "counts" };
export const HELD: VerbGroup<HeldCommand> = {
  summary: "acts relayed in a person's name, held or at once and flagged",
  verbs: {
    counts: verb(
      "held",
      "counts [-h]",
      "count, per kind of act, what waited and what was confirmed or reversed",
      [],
      [],
    ),
  },
  command: () => ({ kind: "held", verb: "counts" }),
};
function countLine(c: HeldCount): string {
  return [
    c.act,
    `held: ${c.waiting} waiting, ${c.settled} settled after ${c.waitedMinutes} minutes in all`,
    `flagged: ${c.flagged} unconfirmed, ${c.confirmed} confirmed after ${c.minutesToConfirm} minutes in all, ${c.reversed} reversed`,
  ].join(" · ");
}
export async function runHeld(
  _command: HeldCommand,
  call: Call,
  out: (text: string) => void,
): Promise<number> {
  const counts = (await call("held-counts", {})) as readonly HeldCount[];
  out(`${counts.length ? counts.map(countLine).join("\n") : "no act has been relayed"}\n`);
  return 0;
}
