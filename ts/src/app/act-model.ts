import type { ActKind } from "#core";

// A held row's state, set only by the act events' apply functions.
export type HeldState = "open" | "flagged" | "approved" | "declined" | "reversed";
// What an act set: the fields before it and after it, as its handler stores them.
export interface ActEffect {
  readonly before: unknown;
  readonly after: unknown;
}
// One moment of an act: the write appends event when the row is at from, and nothing otherwise;
// an apply's stamp carries the effect, stored on the row in the same write; by is the kind of
// actor whose moment it is.
export interface ActStamp {
  readonly seq: number;
  readonly event: "act-applied" | "act-approved" | "act-declined" | "act-reversed";
  readonly from: "open" | "flagged";
  readonly by: "person" | "agent";
  readonly effect?: ActEffect;
}
// An act an agent does in a person's name, with her words and where and when she said them; by
// is the agent's actor text with the session or project token it acted through.
export interface HeldAct {
  readonly kind: "act";
  readonly project: string;
  readonly act: ActKind;
  readonly person: string;
  readonly by: string;
  readonly task: string | null;
  readonly words: string;
  readonly where: string;
  readonly when: string | null;
  readonly payload: unknown;
}
// One act's moments: held, applied (flagged) when at once, and settled with the kind of actor
// that settled it; a moment stored without one reads as an agent's.
export interface ActHistory {
  readonly seq: number;
  readonly act: ActKind;
  readonly person: string;
  readonly state: HeldState;
  readonly held: string;
  readonly applied: string | null;
  readonly settled: { readonly at: string; readonly by: ActStamp["by"] } | null;
}
