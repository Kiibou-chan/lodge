import { type Decision, type Planning, stepsOf } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";

// What overturning a decision does, as the question before it says.
export function overturnWords(planning: Planning, decision: Decision): string {
  const rows = stepsOf(planning.plans);
  const plan = planning.plans.find((each) => each.of === decision.of);
  const built = decision.depends.filter((id) =>
    rows.get(id)?.runs.some((run) => run.kind === "built"),
  ).length;
  const again = `plans the ${plan?.parent == null ? "part" : "subpart"} “${plan?.name ?? ""}” again`;
  return `Overturning this ${again}${built > 0 ? ` and rebuilds ${count(built, "step")}` : ""}.`;
}
