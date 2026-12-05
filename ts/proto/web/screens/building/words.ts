import { type BuildStep, SHAPE_WORDS } from "../../../shared/building.ts";
import { STEP_WORDS } from "../plan/words.ts";

// How a step of a build stands: a step whose builder asks is the coordinator's until it passed
// the question on to her.
export function stepChip(
  step: BuildStep,
  without = false,
): { readonly text: string; readonly tone?: string; readonly done?: true } {
  if (step.state === "asks" && step.holder === "you")
    return { text: "Needs your answer", tone: "question" };
  if (step.state === "look" && without) return { text: "Built, the coordinator looks", tone: "go" };
  if (step.state === "asks" && step.holder === "coordinator")
    return { text: "The coordinator answers", tone: "go" };
  if (step.state === "waits" && step.waitsFor === SHAPE_WORDS)
    return { text: "Waits for the shape of the code", done: true };
  return STEP_WORDS[step.state];
}
