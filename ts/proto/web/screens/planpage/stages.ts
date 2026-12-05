import { sessionGo } from "../../../shared/goConfirmed.ts";
import type { Listed } from "../../../shared/planCalls.ts";
import type { PlanStep } from "../../../shared/planSteps.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { type RunTask, runOf } from "../../../shared/run.ts";
import { count, listed } from "../../parts/count.ts";
import { sentence } from "../../parts/sentence.ts";
import { builtSteps } from "../plan/words.ts";
import { taskWords } from "../run/words.ts";
import { gateWords } from "./words.ts";

// done: it is there, with a go. now: it is being worked on. waits: it waits for the author.
// held: something of another part holds it. todo: not reached.
type StageState = "done" | "now" | "waits" | "held" | "todo";
export interface Stage {
  readonly name: string;
  readonly state: StageState;
  // Who gave its go, or how far it is, in a few words.
  readonly line: string;
  // The stage is the plan's build, which has a page of its own.
  readonly build?: true;
  // The step whose page and chat the stage links to.
  readonly step?: PlanStep;
}

const TASK_STATES: Readonly<Record<RunTask["state"], StageState>> = {
  done: "done",
  doing: "now",
  waits: "waits",
  held: "held",
  todo: "todo",
};
const goWords = (task: RunTask, confirmed: boolean) =>
  task.by === "person"
    ? "Approved by you"
    : task.by === "session"
      ? confirmed
        ? "Approved by the session, confirmed by you"
        : "Approved by the session"
      : "";

// A contract or a shape of the code that is written before its turn in the run says how far it
// is, as its section does.
function taskStage(
  name: string,
  task: RunTask | undefined,
  working: boolean,
  gate?: Plan["contract"] | Plan["shape"],
  confirmed = false,
): Stage {
  if (!task) return { name, state: "done", line: "Not needed: every step is a subpart" };
  const state = TASK_STATES[task.state];
  const stands = state === "todo" && gate ? gateWords(gate) : null;
  if (stands) return { name, state, line: stands.text };
  const line = state === "done" ? goWords(task, confirmed) : sentence(taskWords(task, working));
  return { name, state, line };
}

// Where a plan stands, from its detail questions to all of it built: each stage filled or not,
// who gave its go, and what it waits for. `working` says whether a session works in the plan's chat now.
export function stagesOf(
  planning: Planning,
  plan: Plan,
  working: boolean,
  events: readonly Listed[] = [],
): readonly Stage[] {
  const confirmed = (level: "contract" | "plan" | "shape") =>
    sessionGo(events, planning, plan.of, level)?.confirmed ?? false;
  const tasks = runOf(planning, plan.of)?.tasks ?? [];
  const task = (level: RunTask["level"]) => tasks.find((each) => each.level === level);
  const steps = builtSteps(planning.plans, plan);
  const built = steps.filter((step) => step.state === "built").length;
  const going = steps.filter((step) => step.state !== "draft" && step.state !== "planning");
  const started = going.some((step) => step.state !== "waits" && step.state !== "ready");
  const held = [...new Set(plan.holds.build.map((hold) => `“${hold.name}”`))];
  const asks = steps.filter((step) => step.state === "asks" || step.state === "look").length;
  const building: Stage =
    built === steps.length && steps.length > 0
      ? { name: "Build", state: "done", line: `${count(built, "step")} built`, build: true }
      : asks > 0
        ? {
            name: "Build",
            state: "waits",
            line: `${count(asks, "step")} waiting for you`,
            build: true,
          }
        : started || built > 0
          ? {
              name: "Build",
              state: "now",
              line: `${built} of ${count(steps.length, "step")} built`,
              build: true,
            }
          : held.length > 0 && going.length > 0
            ? {
                name: "Build",
                state: "held",
                line: `Waits for ${listed(held)} built`,
                build: true,
              }
            : { name: "Build", state: "todo", line: "Not started", build: true };
  // A plan from before detail questions has none to show.
  const questions = planning.questions(plan.of).started
    ? [taskStage("Detail questions", task("questions"), working)]
    : [];
  return [
    ...questions,
    {
      ...taskStage("Contract", task("contract"), working, plan.contract, confirmed("contract")),
      step: "contract",
    },
    { ...taskStage("Steps", task("plan"), working, undefined, confirmed("plan")), step: "plan" },
    {
      ...taskStage("Shape of the code", task("shape"), working, plan.shape, confirmed("shape")),
      step: "shape",
    },
    building,
  ];
}
