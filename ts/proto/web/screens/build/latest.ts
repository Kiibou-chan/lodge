import type { Planning, Step } from "../../../shared/plans.ts";

// The run of a step's last build, or null before its first.
export function latestBuild(step: Step): string | null {
  const last = step.runs.findLast((run) => run.kind === "started");
  return last?.kind === "started" ? last.id : null;
}

// Whether a built step waits for the author to look at it and accept it: it is marked so, or its
// part waits for her at every step.
export const waitsForLook = (planning: Planning, step: Step) =>
  step.state === "look" && (step.look || planning.waits(step.part).includes("step"));
