import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Crossing, SubCard } from "../../../shared/subparts.ts";
import { count } from "../../parts/count.ts";

const NEED_WORDS: Readonly<Record<NeedOf, string>> = {
  contract: "needs its contract",
  shape: "needs its shape of the code",
  built: "needs it built",
  "built-first": "needs it built before it is planned",
};
// The most names a line's label lists before it counts the rest.
const SHOWN = 3;

// How far a subpart's own plan is, in a few words.
export function progressOf(card: SubCard): string {
  if (!card.plan || card.steps + card.subparts === 0) return "Not planned yet";
  const steps = card.steps > 0 ? `${card.built} of ${count(card.steps, "step")} built` : "";
  const subs = card.subparts > 0 ? count(card.subparts, "subpart") : "";
  return [subs, steps].filter((each) => each !== "").join(", ");
}

// The label of a line between two subparts: the names that cross, else what the one needs.
export function crossingWords(crossing: Crossing): string {
  const names = crossing.names;
  if (names.length === 0) return crossing.needs.map((need) => NEED_WORDS[need]).join(", ");
  const rest = names.length - SHOWN;
  return rest > 0 ? `${names.slice(0, SHOWN).join(", ")}, and ${rest} more` : names.join(", ");
}

// The lines of the contract a row carries, as a short label.
export const linesWords = (lines: readonly number[]) =>
  lines.length === 0
    ? "Carries no line of the contract"
    : `${lines.length === 1 ? "Line" : "Lines"} ${lines.join(", ")}`;
