import { type GoLevel, type SessionGo, sessionGo } from "../../../shared/goConfirmed.ts";
import type { Listed } from "../../../shared/planCalls.ts";
import { PLAN_STEPS, type PlanStep } from "../../../shared/planSteps.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { type RunTask, runOf } from "../../../shared/run.ts";
import { count } from "../../parts/count.ts";
import { builtSteps } from "../plan/words.ts";

// not started; being talked about; waits for her answer; approved by her; approved by the
// session and not yet confirmed; approved by the session and confirmed by her.
export type CardState = "todo" | "talk" | "waits" | "you" | "session" | "confirmed";
export const CARD_WORDS: Readonly<Record<CardState, string>> = {
  todo: "Not started",
  talk: "Being talked about",
  waits: "Waits for your answer",
  you: "Approved by you",
  session: "Approved by the session",
  confirmed: "Approved by the session, confirmed by you",
};
// What each stage is called in a sentence, and the words of the link to its page.
export const STAGE_NOUNS: Readonly<Record<PlanStep, string>> = {
  contract: "contract",
  plan: "steps",
  shape: "shape of the code",
};
export const NAMES: Readonly<Record<PlanStep, string>> = {
  contract: "Contract",
  plan: "Steps",
  shape: "Shape of the code",
};
export const openWords = (step: PlanStep) => `Open the ${STAGE_NOUNS[step]}`;

export interface Card {
  readonly step: PlanStep;
  readonly number: 1 | 2 | 3;
  readonly name: string;
  readonly state: CardState;
  readonly words: string;
  // One number with a word: how much the stage holds.
  readonly figure: string;
  // A mark for each step of the plan: built or not. Only the steps' card has them.
  readonly marks: readonly ("built" | "open")[];
  // The session's go the author can confirm, where the session gave it.
  readonly go: SessionGo | null;
  // The proposal that waits for her answer.
  readonly proposal: string | null;
}

const level = (step: PlanStep): GoLevel => step;
const stateOf = (task: RunTask | undefined, plan: Plan, step: PlanStep, go: SessionGo | null) => {
  if (!task) return "todo";
  if (task.state === "done")
    return task.by === "person" ? "you" : go?.confirmed ? "confirmed" : "session";
  if (task.state === "waits") return "waits";
  if (task.state === "doing") return "talk";
  const gate = step === "plan" ? plan.steps.length > 0 : plan[step].state !== "none";
  return gate ? "talk" : "todo";
};

// The three stages of a plan as cards: each with its state, who gave its go, and how much it
// holds.
export function cardsOf(
  planning: Planning,
  plan: Plan,
  events: readonly Listed[],
): readonly Card[] {
  const tasks = runOf(planning, plan.of)?.tasks ?? [];
  const steps = builtSteps(planning.plans, plan);
  const marks = steps.map((step) =>
    step.state === "built" ? ("built" as const) : ("open" as const),
  );
  const figures: Readonly<Record<PlanStep, string>> = {
    contract: count(plan.contract.lines.length, "line"),
    plan: `${count(steps.length, "step")}, ${marks.filter((mark) => mark === "built").length} built`,
    shape: count(
      plan.shape.files.reduce((sum, file) => sum + file.things.length, 0),
      "name",
    ),
  };
  return PLAN_STEPS.map((step, at): Card => {
    const task = tasks.find((each) => each.level === step);
    const go =
      task?.state === "done" && task.by === "session"
        ? sessionGo(events, planning, plan.of, level(step))
        : null;
    const state = stateOf(task, plan, step, go);
    return {
      step,
      number: (at + 1) as 1 | 2 | 3,
      name: NAMES[step],
      state,
      words: CARD_WORDS[state],
      figure: figures[step],
      marks: step === "plan" ? marks : [],
      go,
      proposal: state === "waits" ? (task?.proposal ?? null) : null,
    };
  });
}
