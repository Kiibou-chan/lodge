import type { Decision } from "../../shared/plans.ts";

// What the author says when she overturns a decision by taking one of the ways it dropped; null
// where she names no way.
export function takenInstead(decision: Decision, take: unknown): string | null {
  if (typeof take !== "string" || take.trim() === "") return null;
  if (!decision.dropped.some((way) => way.text === take))
    throw new Error("This way is no longer among the ways the decision dropped. Reload the page.");
  return `Take “${take}” instead of “${decision.text}”.`;
}
