// Which step of a plan each event of its thread belongs to: the contract, the steps, or the
// shape of the code. A talk's event is in the step of the task it comes before; a message the
// author wrote in a step's chat is in that step; any other event is in the step that was current
// just before it happened, and a session's event stays in the step its turn ran in until the plan
// moves on.
import { isCall, type Listed } from "./planCalls.ts";
import { type Plan, type Planning, planningFold, planOn } from "./plans.ts";
import { visible } from "./takeback.ts";
import { TALK_TASKS, type TalkTask } from "./talkCalls.ts";

// The three steps of a plan, in the order its planning takes them.
export type PlanStep = TalkTask;
export const PLAN_STEPS: readonly PlanStep[] = TALK_TASKS;
export const isPlanStep = (value: unknown): value is PlanStep =>
  PLAN_STEPS.includes(value as PlanStep);

// The calls that cannot change how far a plan is.
const QUIET = new Set(["look-up", "ran", "stop"]);
const quiet = (event: Listed) =>
  event.kind !== "call" ||
  event.tool === undefined ||
  event.tool.startsWith("talk-") ||
  QUIET.has(event.tool);

// The step a plan is in: the contract until it has its go, the steps until they have theirs, then
// the shape of the code.
export function currentStep(planning: Planning, of: string): PlanStep {
  return stepOf(planOn(planning.plans, of));
}
const stepOf = (plan: Plan | undefined): PlanStep => {
  if (!plan || plan.contract.state !== "accepted") return "contract";
  return plan.state === "planning" || plan.state === "proposed" ? "plan" : "shape";
};

// The calls that hide events from before them, or bring them back.
const REWRITES: ReadonlySet<string> = new Set(["take-back", "bring-back", "discard"]);

const fieldStep = (event: Listed, field: "task" | "step"): PlanStep | null => {
  const value = (event as unknown as Readonly<Record<string, unknown>>)[field];
  return isPlanStep(value) ? value : null;
};

// The step of the event that asked the first point of an answer (a `respond`), where there is one.
const askedIn = (event: Listed, by: ReadonlyMap<string, PlanStep>): PlanStep | null => {
  const { tool, answers } = event as unknown as {
    tool?: string;
    answers?: readonly { point: string }[];
  };
  const point = tool === "respond" ? answers?.[0]?.point : undefined;
  return point === undefined ? null : (by.get(point) ?? null);
};

export interface Steps {
  // The step of every event in the thread of the plan, by the event's id.
  readonly of: ReadonlyMap<string, PlanStep>;
  // The step the plan's next turn runs in.
  readonly turn: PlanStep;
}
// The steps of the events of the thread of the plan `of`; events of other threads have none.
// Taken-back events keep the step they happened in. The plan is folded once through the events;
// a taking back or bringing back of events folds it again from the events that stand.
export function stepsOfEvents(events: readonly Listed[], of: string): Steps {
  const by = new Map<string, PlanStep>();
  let current: PlanStep = "contract";
  let turn: PlanStep = "contract";
  let fold = planningFold([]);
  events.forEach((event, at) => {
    if (REWRITES.has(event.tool ?? "")) {
      fold = planningFold([]);
      for (const kept of visible(events.slice(0, at + 1))) fold.add(kept);
    } else fold.add(event);
    const own = event.thread === of;
    const task = own && event.tool?.startsWith("talk-") ? fieldStep(event, "task") : null;
    const said =
      own && event.by === "person" ? (fieldStep(event, "step") ?? askedIn(event, by)) : null;
    if (own) by.set(event.id, task ?? said ?? (event.by === "session" ? turn : current));
    if (own && event.by === "person") turn = said ?? current;
    if (task !== null) turn = task;
    if (!quiet(event) || isCall(event, "answer")) {
      const now = stepOf(planOn(fold.plans(), of));
      if (now !== current) turn = now;
      current = now;
    }
  });
  return { of: by, turn };
}
