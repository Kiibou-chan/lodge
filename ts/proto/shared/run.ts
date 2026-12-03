// The planning of one part as a run of tasks: each contract, each plan, and each shape of the
// code is one task, in the order the session works them out.
import type { Level } from "./planCalls.ts";
import type { Plan, Planning } from "./plans.ts";

type Planned = Exclude<Level, "step">;
// todo: not reached. doing: the session works it out now. waits: it waits for the author's go.
// done: it has a go.
type TaskState = "todo" | "doing" | "waits" | "done";
export interface RunTask {
  readonly level: Planned;
  // The part or subpart it is of, with its name and how deep it is below the part.
  readonly of: string;
  readonly name: string;
  readonly depth: number;
  readonly state: TaskState;
  // Who gave its go.
  readonly by: "person" | "session" | null;
  // The proposal that waits for the author.
  readonly proposal: string | null;
  // How many decisions the session noted in it that still stand.
  readonly decisions: number;
  // What a plan holds.
  readonly steps: number;
  readonly subparts: number;
}
export interface Run {
  readonly part: string;
  readonly name: string;
  readonly tasks: readonly RunTask[];
  // The task the session works on or would work on next; null once everything has a go.
  readonly next: RunTask | null;
  // The last task that got a go.
  readonly last: RunTask | null;
  readonly paused: boolean;
  readonly waits: readonly Level[];
  readonly decisions: number;
}

const rowsDone = (plan: Plan) =>
  plan.steps.length > 0 && plan.steps.every((step) => step.state !== "draft");

// The tasks of one plan, in order: its contract, its rows, and the shape of the code where it has
// steps that are built directly or no rows yet.
function tasksOf(plan: Plan, counted: (level: Planned, of: string) => number) {
  const base = { of: plan.of, name: plan.name, depth: plan.depth, steps: 0, subparts: 0 };
  const direct = plan.steps.filter((step) => !step.sub).length;
  const gate = (level: Planned, of: Plan["contract"] | Plan["shape"]) => ({
    ...base,
    level,
    done: of.state === "accepted",
    by: of.by,
    proposal: of.proposal,
    decisions: counted(level, plan.of),
  });
  return [
    gate("contract", plan.contract),
    {
      ...base,
      level: "plan" as const,
      done: plan.proposal === null && rowsDone(plan),
      by: plan.by,
      proposal: plan.proposal,
      decisions: counted("plan", plan.of),
      steps: direct,
      subparts: plan.steps.length - direct,
    },
    ...(direct > 0 || plan.steps.length === 0 ? [gate("shape", plan.shape)] : []),
  ];
}

// The run of one part's planning; null where the author has not started its plan.
export function runOf(planning: Planning, part: string): Run | null {
  const plans = planning.plans.filter((plan) => plan.part === part);
  const [root] = plans;
  if (!root) return null;
  const standing = planning.decisions.filter((each) => each.part === part && !each.overturned);
  const counted = (level: Planned, of: string) =>
    standing.filter((each) => each.level === level && each.of === of).length;
  const listed = plans.flatMap((plan) => tasksOf(plan, counted));
  const at = listed.findIndex((task) => !task.done);
  const tasks = listed.map(
    ({ done, ...task }, index): RunTask => ({
      ...task,
      state: done
        ? "done"
        : task.proposal !== null
          ? "waits"
          : index === at && !planning.paused.has(part)
            ? "doing"
            : "todo",
    }),
  );
  return {
    part,
    name: root.name,
    tasks,
    next: tasks[at] ?? null,
    last: tasks.findLast((task) => task.state === "done") ?? null,
    paused: planning.paused.has(part),
    waits: planning.waits(part),
    decisions: standing.length,
  };
}
