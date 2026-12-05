import type { BuildStep } from "../../../shared/building.ts";
import { STEP_WORDS } from "../plan/words.ts";

// How a step of a build stands: a step whose builder asks is the coordinator's until it passed
// the question on to her.
export function stepChip(step: BuildStep) {
  if (step.state === "asks" && step.holder === "coordinator")
    return { text: "The coordinator answers", tone: "go" };
  return STEP_WORDS[step.state];
}
