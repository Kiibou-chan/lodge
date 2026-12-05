import type { LineChange } from "../../../shared/rounds.ts";

// How a line of a later round's contract stands against what is built, as its mark says it.
export const CHANGE_WORDS: Readonly<Record<LineChange["kind"], string>> = {
  unchanged: "Unchanged",
  changed: "Changed",
  new: "New",
};

// The line every stage of a rework holds, shown first and never written by a stage.
export const FIXED_LINE = "All contracts of the features still hold.";

// The mark of a part from its second round on.
export const roundWords = (round: number) => `Round ${round}`;
