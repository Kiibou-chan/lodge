// A step built against a stand-in: it was built needing only the contract or the shape of
// something of another part, and that is not built yet, so it ran against what was promised and
// not against the real thing.
import { type Planning, planOn, type Step, stepsOf } from "./plans.ts";

// What a built step stood in for, by name; empty where it is not built or stood in for nothing.
export function standsInFor(planning: Planning, step: Step): readonly string[] {
  if (step.state !== "built" && step.state !== "look") return [];
  const steps = stepsOf(planning.plans);
  const built = (on: string) =>
    steps.get(on)?.state === "built" || planOn(planning.plans, on)?.state === "built";
  return step.needs
    .filter((need) => (need.of === "contract" || need.of === "shape") && !built(need.on))
    .map((need) => planning.names.get(need.on) ?? need.on);
}
