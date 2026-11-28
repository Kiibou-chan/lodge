import type { ActKind } from "#core";

// A held row's state, set only by the act events' apply functions.
export type HeldState = "open" | "flagged" | "approved" | "declined" | "reversed";
// One moment of an act: the write appends event when the row is at from, and nothing otherwise.
export interface ActStamp {
  readonly seq: number;
  readonly event: "act-applied" | "act-approved" | "act-declined" | "act-reversed";
  readonly from: "open" | "flagged";
}
// An act an agent does in a person's name, with her words and where and when she said them.
export interface HeldAct {
  readonly kind: "act";
  readonly project: string;
  readonly act: ActKind;
  readonly person: string;
  readonly task: string | null;
  readonly words: string;
  readonly where: string;
  readonly when: string | null;
  readonly payload: unknown;
}
