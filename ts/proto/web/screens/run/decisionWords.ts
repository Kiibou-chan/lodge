import { type Decision, type Planning, stepsOf } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";

// How much of the plan depends on a decision, in a sentence.
export function dependsWords(planning: Planning, decision: Decision): string {
  const rows = stepsOf(planning.plans);
  const subparts = decision.depends.filter((id) => rows.get(id)?.sub).length;
  const steps = decision.depends.length - subparts;
  const named = [
    subparts > 0 && count(subparts, "subpart"),
    steps > 0 && count(steps, "step"),
  ].filter(Boolean);
  if (named.length === 0) return "Nothing depends on it yet";
  return `${named.join(" and ")} ${decision.depends.length === 1 ? "depends" : "depend"} on it`;
}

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
