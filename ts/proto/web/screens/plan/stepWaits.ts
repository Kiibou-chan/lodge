import { type Plan, planOn, type Step, stepsOf } from "../../../shared/plans.ts";
import { SHAPE_CHIP, STEP_WORDS } from "./words.ts";

interface Chip {
  readonly text: string;
  readonly tone?: string | undefined;
  readonly done?: true | undefined;
}
// How a step stands as its chip says it. A waiting step names what holds it back, in the order the
// server counts it: a step it needs that is not built, the contract of its plan, then the shape
// of the code. Where the steps whose question went to the author are known, a step whose builder
// asks says whose answer it waits for.
export function planStepChip(
  plans: readonly Plan[],
  step: Step,
  passed: ReadonlySet<string> | null = null,
): Chip {
  const words = STEP_WORDS[step.state];
  if (step.state === "asks" && passed !== null)
    return passed.has(step.id)
      ? { text: "Needs your answer", tone: "question" }
      : { text: "The coordinator answers", tone: "go" };
  if (step.state !== "waits") return words;
  const plan = planOn(plans, step.under);
  const all = stepsOf(plans);
  const early =
    step.needs.some(
      (need) =>
        need.of !== "contract" && need.of !== "shape" && all.get(need.on)?.state !== "built",
    ) || (plan?.holds.build.length ?? 0) > 0;
  if (early) return words;
  if (plan && plan.contract.state !== "accepted")
    return plan.state === "proposed" || plan.contract.state === "proposed"
      ? STEP_WORDS.draft
      : { text: "Waits for the contract", done: true };
  return SHAPE_CHIP;
}
