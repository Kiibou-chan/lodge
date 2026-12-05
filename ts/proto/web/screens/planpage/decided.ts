import type { Listed, Way } from "../../../shared/planCalls.ts";
import type { Planning } from "../../../shared/plans.ts";
import type { Question } from "../../../shared/questions.ts";
import type { Point } from "../chat/view.ts";
import { LEVEL_WORDS } from "../run/words.ts";

// One thing decided in a plan as a card shows it: the way taken beside the ways dropped, who
// decided, and what it touches. `decision` is the session's decision it is, which she can
// overturn; her own answers have none. `settled` is a point asked of her that the session settled
// without her answer.
export interface DecidedCard {
  readonly id: string;
  readonly by: "author" | "session" | "settled";
  readonly question: string | null;
  readonly taken: Way;
  readonly dropped: readonly Way[];
  readonly level: string | null;
  // The rows of the plan that depend on it, by their numbers; null where every row does.
  readonly touches: readonly number[] | null;
  readonly decision: string | null;
}

// The decisions of the session in a plan that stand, and the questions she answered in its chat,
// each as a card.
export function decidedCards(
  planning: Planning,
  of: string,
  questions: readonly Question[],
  points: readonly Point[],
  // Why the session settled each point it settled, by the point's ID.
  reasons: ReadonlyMap<string, string>,
): readonly DecidedCard[] {
  const plan = planning.plans.find((each) => each.of === of);
  const numbers = new Map(plan?.steps.map((step, at) => [step.id, at + 1]));
  const asking = new Map(
    questions.flatMap((each) => (each.decision ? [[each.decision, each]] : [])),
  );
  const sessions = planning.decisions
    .filter((each) => each.of === of && !each.overturned)
    .map(
      (each): DecidedCard => ({
        id: each.id,
        by: "session",
        question: asking.get(each.id)?.text ?? null,
        taken: { text: each.text, why: each.why },
        dropped: each.dropped,
        level: LEVEL_WORDS[each.level],
        touches:
          each.depends.length === numbers.size
            ? null
            : each.depends.flatMap((id) => numbers.get(id) ?? []),
        decision: each.id,
      }),
    );
  const about = new Map(questions.flatMap((each) => (each.point ? [[each.point, each]] : [])));
  const hers = points
    .filter((point) => !point.waits && point.answer !== null)
    .map((point): DecidedCard => {
      const question = about.get(point.id);
      const answer = point.answer ?? "";
      const ways: readonly Way[] =
        question?.ways ?? point.choices.map((text) => ({ text, why: "" }));
      return {
        id: point.id,
        by: "author",
        question: point.text,
        taken: { text: answer, why: "" },
        dropped: ways.filter((way) => !answer.split("\n").includes(way.text)),
        level: null,
        touches: null,
        decision: null,
      };
    });
  const settled = points
    .filter((point) => !point.waits && point.state === "settled" && point.answer === null)
    .map((point): DecidedCard => {
      const question = about.get(point.id);
      const ways: readonly Way[] =
        question?.ways ?? point.choices.map((text, at) => ({ text, why: point.means[at] ?? "" }));
      const picked = (question ? ways[question.pick]?.text : null) ?? point.recommended ?? null;
      const taken = ways.find((way) => way.text === picked);
      return {
        id: point.id,
        by: "settled",
        question: point.text,
        taken: {
          text: taken?.text ?? reasons.get(point.id) ?? "",
          why: taken ? (reasons.get(point.id) ?? taken.why) : "",
        },
        dropped: ways.filter((way) => way !== taken),
        level: null,
        touches: null,
        decision: null,
      };
    });
  return [...hers, ...settled, ...sessions];
}

// Why the session settled each point it settled, by the point's ID.
export function reasonsOf(events: readonly Listed[]): ReadonlyMap<string, string> {
  return new Map(
    events.flatMap((event) =>
      event.kind === "call" &&
      event.tool === "settle-point" &&
      "point" in event &&
      "reason" in event
        ? [[String(event.point), String(event.reason)] as const]
        : [],
    ),
  );
}
