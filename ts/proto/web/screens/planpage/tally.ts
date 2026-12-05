import type { Listed } from "../../../shared/planCalls.ts";
import type { Planning } from "../../../shared/plans.ts";
import { runOf } from "../../../shared/run.ts";
import { talkOf } from "../../../shared/talk.ts";
import { TALK_TASKS, type TalkTask } from "../../../shared/talkCalls.ts";
import { count } from "../../parts/count.ts";
import type { Point } from "../chat/view.ts";
import { decidedCards, reasonsOf } from "./decided.ts";

export interface TalkTally {
  readonly done: number;
  // The things a talk assumed for the author, over all its talks.
  readonly assumed: number;
  // The talk that is current: the one before the task the session works on, or else the last
  // that started; null before any started.
  readonly current: TalkTask | null;
}

export function talksTally(events: readonly Listed[], planning: Planning, of: string): TalkTally {
  const talks = TALK_TASKS.map((task) => talkOf(events, of, task));
  const next = runOf(planning, of)?.next?.level;
  const current =
    talks.find((talk) => talk.task === next && talk.started) ??
    talks.findLast((talk) => talk.started);
  return {
    done: talks.filter((talk) => talk.done).length,
    assumed: talks.reduce(
      (sum, talk) => sum + talk.settled.filter((each) => each.assumption).length,
      0,
    ),
    current: current?.task ?? null,
  };
}

export interface DecisionTally {
  readonly decided: number;
  readonly open: number;
}

// How many questions and decisions of a plan are decided and how many wait: the open points of
// the plan's chat, and the detail questions neither answered nor decided.
export function decisionsTally(
  planning: Planning,
  of: string,
  points: readonly Point[],
  events: readonly Listed[],
): DecisionTally {
  const list = planning.questions(of);
  const cards = decidedCards(planning, of, list.questions, points, reasonsOf(events));
  const asking = list.questions.filter(
    (each) => !each.answered && each.decision === null && each.point === null,
  ).length;
  const open = points.filter((point) => point.state === "open" && !point.waits).length;
  return { decided: cards.length, open: open + asking };
}

export const decisionsWords = (tally: DecisionTally) =>
  `${count(tally.decided, "decision")}, ${count(tally.open, "open question")}`;
