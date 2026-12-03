// The planning of one part or subpart as a run of tasks: its detail questions, its contract, its
// plan, and its shape of the code, in the order its session works them out. Each plan has a run
// and a chat of its own.
import type { Level } from "./planCalls.ts";
import type { Hold, Plan, Planning } from "./plans.ts";
import type { QuestionList } from "./questions.ts";

type Planned = Exclude<Level, "step"> | "questions";
// todo: not reached. held: something it needs is not there yet. doing: the session works it out
// now. waits: it waits for the author's go. done: it has a go.
type TaskState = "todo" | "held" | "doing" | "waits" | "done";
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
  // What it waits for, while it is held.
  readonly held: readonly Hold[];
}
export interface Run {
  // The part or subpart whose plan it is, and the part that one belongs to.
  readonly of: string;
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

// The detail questions of a plan as its first task. A plan whose contract was proposed before
// plans had questions has them done. `asks`: the list or her questions wait for the author.
function questionsTask(plan: Plan, list: QuestionList) {
  const before =
    !list.started && (plan.contract.state === "accepted" || plan.contract.state === "proposed");
  const stage = before ? "done" : list.stage;
  return {
    of: plan.of,
    name: plan.name,
    depth: plan.depth,
    steps: 0,
    subparts: 0,
    level: "questions" as const,
    done: stage === "done",
    asks: stage === "sorting" || stage === "asking",
    held: [],
    by: list.confirmed ? ("person" as const) : null,
    proposal: null,
    decisions: list.questions.filter((each) => each.decision !== null).length,
  };
}

// The tasks of one plan, in order: its contract, its rows, and the shape of the code where it has
// steps that are built directly or no rows yet.
function tasksOf(plan: Plan, counted: (level: Planned) => number) {
  const base = {
    of: plan.of,
    name: plan.name,
    depth: plan.depth,
    steps: 0,
    subparts: 0,
    asks: false,
  };
  const { holds } = plan;
  const direct = plan.steps.filter((step) => !step.sub).length;
  const gate = (level: Planned, of: Plan["contract"] | Plan["shape"]) => ({
    ...base,
    level,
    done: of.state === "accepted",
    held: level === "shape" ? holds.shape : holds.plan,
    by: of.by,
    proposal: of.proposal,
    decisions: counted(level),
  });
  return [
    gate("contract", plan.contract),
    {
      ...base,
      level: "plan" as const,
      done: plan.proposal === null && rowsDone(plan),
      held: holds.plan,
      by: plan.by,
      proposal: plan.proposal,
      decisions: counted("plan"),
      steps: direct,
      subparts: plan.steps.length - direct,
    },
    ...(direct > 0 || plan.steps.length === 0 ? [gate("shape", plan.shape)] : []),
  ];
}

// The run of one plan; null where there is no plan of that part or subpart yet.
export function runOf(planning: Planning, of: string): Run | null {
  const plan = planning.plans.find((each) => each.of === of);
  if (!plan) return null;
  const standing = planning.decisions.filter((each) => each.of === of && !each.overturned);
  const counted = (level: Planned) => standing.filter((each) => each.level === level).length;
  const listed = [questionsTask(plan, planning.questions(of)), ...tasksOf(plan, counted)];
  const at = listed.findIndex((task) => !task.done);
  const paused = planning.paused.has(plan.part);
  const tasks = listed.map(
    ({ done, asks, ...task }, index): RunTask => ({
      ...task,
      held: done ? [] : task.held,
      state: done
        ? "done"
        : task.proposal !== null || asks
          ? "waits"
          : index !== at || paused
            ? "todo"
            : task.held.length > 0
              ? "held"
              : "doing",
    }),
  );
  return {
    of,
    part: plan.part,
    name: plan.name,
    tasks,
    next: tasks[at] ?? null,
    last: tasks.findLast((task) => task.state === "done") ?? null,
    paused,
    waits: planning.waits(plan.part),
    decisions: standing.length,
  };
}
