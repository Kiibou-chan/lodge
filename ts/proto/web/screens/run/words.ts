import type { Level, NeedOf } from "../../../shared/planCalls.ts";
import type { Hold, Holds, Plan } from "../../../shared/plans.ts";
import type { RunTask } from "../../../shared/run.ts";
import { count, listed } from "../../parts/count.ts";

// The places where the session waits for the person where she chose so, as a checkbox names each.
export const WAIT_LABELS: Readonly<Record<Level, string>> = {
  contract: "The contract",
  plan: "The plan",
  shape: "The shape of the code",
  step: "Every built step",
};
// Why a proposal waits for her although she did not choose to be asked at its level.
export const MUST_WORDS = {
  problem: "You are asked because the check found something the session did not fix",
  change: "You are asked because it changes something you accepted",
} as const;
// What declines a proposed plan, the one kind of proposal at a plan's levels she can decline.
export const PLAN_DECLINE = "Not now";
// Why she cannot answer a proposal yet while the turn that proposed it runs.
export const TURN_RUNS = "Answer after the session’s turn has finished.";
export const LEVEL_WORDS = {
  contract: "Contract",
  plan: "Plan",
  shape: "Shape of the code",
  questions: "Detail questions",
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
// What is needed of something, as the end of "Needs …" and of "waits for …".
export const needWords = (name: string, of: NeedOf) =>
  of === "built"
    ? `“${name}” built`
    : of === "built-first"
      ? `“${name}” built before it is planned`
      : `the ${of === "shape" ? "shape of the code" : "contract"} of “${name}”`;
// A hold that waits for something built before planning says so, whatever the stage.
const heldBy = (held: readonly Hold[], of: NeedOf) =>
  listed([
    ...new Set(held.map((hold) => needWords(hold.name, hold.of === "built-first" ? hold.of : of))),
  ]);
// What something still waits for, one sentence for each stage that is held back.
export function holdWords(holds: Holds): readonly string[] {
  return [
    holds.plan.length > 0 && `Planning waits for ${heldBy(holds.plan, "contract")}`,
    holds.shape.length > 0 && `Shape of the code waits for ${heldBy(holds.shape, "shape")}`,
    holds.build.length > 0 &&
      `Building waits for ${listed([...new Set(holds.build.map((hold) => `“${hold.name}”`))])}`,
  ].filter((each) => each !== false);
}

// How a task of a run stands, in a few words. `working` says whether a session works in the
// plan's chat now.
export function taskWords(task: RunTask, working = true): string {
  switch (task.state) {
    case "todo":
      return "not started";
    case "held":
      return `waits for ${heldBy(task.held, task.level === "shape" ? "shape" : "contract")}`;
    case "doing":
      return working ? "being worked out now" : "not finished, and no session works on it";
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
