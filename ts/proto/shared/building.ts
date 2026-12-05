// The build of a finished plan: its thread, and how its steps stand while a coordinator session
// builds them. The server and the page both read it from here.
import { latestBuild, waitsForLook } from "./latestBuild.ts";
import { isCall, type Listed } from "./planCalls.ts";
import { type Plan, type Planning, planOn, type Step, stepsOf } from "./plans.ts";
import { visible } from "./takeback.ts";

const PREFIX = "build:";
// The thread of the build of the plan of a part or subpart, in the project's chat file. A planning
// thread is the ID of its part, which never carries the prefix.
export const buildThread = (of: string) => `${PREFIX}${of}`;
export const isBuildThread = (thread: string | null): thread is string =>
  thread?.startsWith(PREFIX) === true;
// The part or subpart whose build a thread is; null for any other thread.
export const buildOf = (thread: string | null): string | null =>
  isBuildThread(thread) ? thread.slice(PREFIX.length) : null;

// unbuilt: the plan is finished and no builder ran. building: a builder ran and a step is left.
// built: every step is built.
export type BuildStage = "unbuilt" | "building" | "built";
// Who a step that needs an answer waits for: the coordinator while it has the question, the author
// where it passed it on.
export type Holder = "coordinator" | "you";
export interface BuildStep {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  readonly state: Step["state"];
  readonly sub: boolean;
  // The builds of the step so far, and the latest one's ID.
  readonly runs: number;
  readonly run: string | null;
  // What the latest build reported, and the builder's question where it asks.
  readonly report: string | null;
  readonly asks: string | null;
  // Who the step waits for; null where it waits for no one.
  readonly holder: Holder | null;
  readonly waitsFor: string | null;
  // The step looks like this to the author: she looks at it before the steps after it start.
  readonly look: boolean;
}
export interface Building {
  readonly of: string;
  readonly thread: string;
  readonly name: string;
  readonly stage: BuildStage;
  readonly steps: readonly BuildStep[];
  // The parts its steps are built in, which a merge is of.
  readonly parts: readonly string[];
  // The steps built, and all that builders build.
  readonly built: number;
  readonly total: number;
  // What of the build waits for her.
  readonly waitsForYou: "answer" | "look" | null;
  // The shape of the code is not finished, so no builder can start yet.
  readonly shapeOpen: boolean;
}

// Whether the author started the build of a plan: its build chat has something in it.
export const buildStarted = (events: readonly Listed[], of: string) =>
  visible(events).some((event) => event.thread === buildThread(of));

// The steps whose latest builder question went to the author: the coordinator passed it on, and
// no later build or answer has closed it.
export function passedSteps(events: readonly Listed[]): ReadonlySet<string> {
  const passed = new Set<string>();
  for (const event of visible(events)) {
    if (isCall(event, "build-pass")) passed.add(event.step);
    else if (isCall(event, "built") || isCall(event, "build-back") || isCall(event, "build-stop"))
      passed.delete(event.step);
  }
  return passed;
}

// A part of the plan whose merge into the project's branch stopped, and has not been tried again
// with success: git's words, or the agent's.
export interface StoppedMerge {
  readonly part: string;
  readonly name: string;
  readonly outcome: string;
  readonly text: string;
}

// The merges of the plan's parts that stopped, as the latest merge of each part left them.
export function stoppedMerges(
  events: readonly Listed[],
  planning: Planning,
  of: string,
): readonly StoppedMerge[] {
  const parts = new Set(planOn(planning.plans, of)?.steps.map((step) => step.part));
  const last = new Map<string, StoppedMerge>();
  for (const event of visible(events))
    if (isCall(event, "merge") && parts.has(event.part))
      last.set(event.part, {
        part: event.part,
        name: planning.names.get(event.part) ?? event.part,
        outcome: event.outcome,
        text: event.text,
      });
  return [...last.values()].filter((each) => each.outcome !== "merged");
}

// What a step waits for where no step before it does.
export const SHAPE_WORDS = "the shape of the code";
export const listed = (names: readonly string[]) =>
  names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")}, and ${names.at(-1)}`;

const waitsOn = (step: Step, steps: ReadonlyMap<string, Step>): string | null => {
  const names = step.needs.flatMap((need) => {
    const on = steps.get(need.on);
    return on && on.state !== "built" && on.state !== "look" ? [on.name] : [];
  });
  return names.length > 0 ? listed(names) : step.state === "waits" ? SHAPE_WORDS : null;
};

function stepView(
  planning: Planning,
  step: Step,
  steps: ReadonlyMap<string, Step>,
  passed: ReadonlySet<string>,
): BuildStep {
  const last = step.runs.findLast((run) => "text" in run);
  const asking = step.state === "asks";
  return {
    id: step.id,
    name: step.name,
    text: step.text,
    state: step.state,
    sub: step.sub,
    runs: step.runs.filter((run) => run.kind === "started").length,
    run: latestBuild(step),
    report: last && "text" in last ? last.text : null,
    asks: asking && last && "text" in last ? last.text : null,
    holder: asking ? (passed.has(step.id) ? "you" : "coordinator") : null,
    waitsFor: step.state === "waits" ? waitsOn(step, steps) : null,
    look: waitsForLook(planning, step),
  };
}

const finished = (plan: Plan) => plan.state === "building" || plan.state === "built";

// The build of a plan, or null while the plan has no go on its rows.
export function buildingOf(
  planning: Planning,
  of: string,
  passed: ReadonlySet<string> = new Set(),
  // Whether the build runs without her, so that no look is hers.
  without = false,
): Building | null {
  const plan = planOn(planning.plans, of);
  if (!plan || !finished(plan)) return null;
  const steps = stepsOf(planning.plans);
  const views = plan.steps.map((step) => stepView(planning, step, steps, passed));
  const direct = views.filter((step) => !step.sub);
  const built = direct.filter((step) => step.state === "built").length;
  const started = direct.some((step) => step.runs > 0);
  const stuck = views.find((step) => step.holder === "you");
  return {
    of,
    thread: buildThread(of),
    name: planning.names.get(of) ?? plan.name,
    stage: plan.state === "built" ? "built" : started ? "building" : "unbuilt",
    steps: views,
    parts: [...new Set(plan.steps.map((step) => step.part))],
    built,
    total: direct.length,
    waitsForYou: stuck
      ? "answer"
      : !without && views.some((step) => step.state === "look")
        ? "look"
        : null,
    shapeOpen: !started && views.some((step) => step.waitsFor === SHAPE_WORDS),
  };
}
