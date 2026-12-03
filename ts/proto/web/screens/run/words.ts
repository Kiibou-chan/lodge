import type { Level } from "../../../shared/planCalls.ts";
import type { Plan } from "../../../shared/plans.ts";
import type { RunTask } from "../../../shared/run.ts";
import { count } from "../../parts/count.ts";

// The places where the session waits for the person where she chose so, as a checkbox names each.
export const WAIT_LABELS: Readonly<Record<Level, string>> = {
  contract: "The contract",
  plan: "The plan",
  shape: "The shape of the code",
  step: "Every built step",
};
// Why a proposal waits for her although she did not choose to be asked at its level.
export const MUST_WORDS = {
  problem: "A problem the session cannot fix",
  change: "A change to something you accepted",
} as const;
export const LEVEL_WORDS = {
  contract: "Contract",
  plan: "Plan",
  shape: "Shape of the code",
} as const;

// Whether a plan is of a part or of a subpart, as a sentence names it.
export const kindOf = (plan: Pick<Plan, "parent">) => (plan.parent === null ? "part" : "subpart");

// What a task of a run is called: the level alone for the part itself, with the name for a subpart.
export function taskName(task: RunTask): string {
  const level = LEVEL_WORDS[task.level];
  if (task.depth === 0) return level;
  return task.level === "shape" ? `${level} for “${task.name}”` : `${level} of “${task.name}”`;
}

const rows = (task: RunTask) =>
  [
    task.steps > 0 && count(task.steps, "step"),
    task.subparts > 0 && count(task.subparts, "subpart"),
  ]
    .filter(Boolean)
    .join(" and ");
// How a task of a run stands, in a few words.
export function taskWords(task: RunTask): string {
  switch (task.state) {
    case "todo":
      return "not started";
    case "doing":
      return "being worked out now";
    case "waits":
      return "waits for you";
    default: {
      const held = task.level === "plan" ? `${rows(task)}, ` : "";
      const noted = task.decisions > 0 ? ` (${count(task.decisions, "decision")})` : "";
      return task.by === "person"
        ? `${held}accepted by you${noted}`
        : `${held}decided by the session${noted}`;
    }
  }
}
