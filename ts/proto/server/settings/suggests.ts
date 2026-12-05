// The model and effort a planner suggests for building a row, as its call gives them, and what
// its session is told about suggesting.
import type { Suggests } from "../../shared/planCalls.ts";
import { EFFORTS, MODELS, type SuggestionUse } from "../../shared/sessions.ts";

// The suggestion a `step` or `step-edit` call carries, undefined where it carries none, or a
// refusal.
export function suggestsIn(body: Readonly<Record<string, unknown>>): Suggests | undefined {
  const given = body["suggests"];
  if (given == null) return undefined;
  const { model, effort, why } = given as Record<string, unknown>;
  if (model !== undefined && !(MODELS as readonly unknown[]).includes(model))
    throw new Error(`"suggests" takes "model" as one of ${MODELS.join(", ")}`);
  if (effort !== undefined && !(EFFORTS as readonly unknown[]).includes(effort))
    throw new Error(`"suggests" takes "effort" as one of ${EFFORTS.join(", ")}`);
  if (typeof why !== "string" || why.trim() === "")
    throw new Error('"suggests" needs "why": one sentence on why this step needs it');
  if (model === undefined && effort === undefined)
    throw new Error('"suggests" names a "model", an "effort", or both');
  return {
    ...(typeof model === "string" ? { model } : {}),
    ...(typeof effort === "string" ? { effort } : {}),
    why: why.trim(),
  };
}

// What a planning session is told about suggesting a model and an effort for its steps.
export const suggestsNote = (use: SuggestionUse) =>
  use === "off"
    ? '\nThe author does not ask for a model or an effort for steps: give no "suggests".'
    : `\nWhere a step needs a stronger or a lighter builder than most, give it "suggests" with "why". Add a "model" (${MODELS.join(", ")}), an "effort" (${EFFORTS.join(", ")}), or both. ${use === "use" ? "The author's approval of the plan takes it." : "The author sees it beside the step and decides."}`;
