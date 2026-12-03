import type { PlanNote } from "../../shared/planCalls.ts";
import { planFindings } from "../../shared/planCheck.ts";
import type { Plan } from "../../shared/plans.ts";

// What the plan check finds without a model, as notes for the planner: those it fixes in the
// plan's rows, or those it fixes in its shape of the code.
export function plainNotes(
  plan: Plan,
  plans: readonly Plan[],
  level: "rows" | "shape",
): readonly PlanNote[] {
  return planFindings(plan, plans)
    .filter((each) => each.in === level)
    .map(({ about, text }): PlanNote => {
      if (about.kind === "line") return { line: about.line, text };
      if (about.kind === "row") return { step: about.step, text };
      if (about.kind === "name") return { path: about.path, name: about.name, text };
      return { path: about.path, text };
    });
}
