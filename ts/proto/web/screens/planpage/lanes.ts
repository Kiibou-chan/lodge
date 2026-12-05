import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Plan, Planning, Step } from "../../../shared/plans.ts";
import { namedIn } from "../plan/words.ts";
import { orderLevels } from "./levelOrder.ts";

export interface LaneCard {
  readonly step: Step;
  // Its number in the plan's list of rows.
  readonly number: number;
}
// Something of another part or plan that a row needs, with whether it is there.
export interface Outside {
  readonly key: string;
  readonly name: string;
  readonly of: NeedOf;
  readonly ready: boolean;
}
// A need drawn as a line: from what is needed, a row or something outside, to the row needing it.
interface Tie {
  readonly from: string;
  readonly to: string;
  readonly of: NeedOf;
}
export interface Lanes {
  // The steps in levels, top to bottom: each stands below every step of this plan it needs, and
  // the steps of one level can be built at the same time. A level is in the order that keeps the
  // ties from crossing.
  readonly levels: readonly (readonly LaneCard[])[];
  readonly outside: readonly Outside[];
  // What the whole plan needs of other parts, which every row waits for.
  readonly whole: readonly Outside[];
  readonly ties: readonly Tie[];
}

const outsideKey = (on: string, of: NeedOf) => `outside-${on}-${of}`;
// Which of a row's holds says whether a need of this kind is there yet.
const HOLD_OF = {
  contract: "plan",
  shape: "shape",
  built: "build",
  "built-first": "plan",
} as const;

// The steps of a plan laid out by what they wait for, with their needs as ties.
export function lanesOf(planning: Planning, plan: Plan): Lanes {
  const own = new Map(plan.steps.map((step, at) => [step.id, { step, number: at + 1 }]));
  const levelOf = new Map<string, number>();
  const placing = new Set<string>();
  const place = (step: Step): number => {
    const known = levelOf.get(step.id);
    if (known !== undefined) return known;
    // A ring of rows is refused by the server; this keeps a page from looping on an old one.
    if (placing.has(step.id)) return 0;
    placing.add(step.id);
    const before = step.needs.flatMap((need) => {
      const needed = own.get(need.on);
      return needed ? [place(needed.step) + 1] : [];
    });
    const level = Math.max(0, ...before);
    levelOf.set(step.id, level);
    return level;
  };
  const levels: LaneCard[][] = [];
  for (const card of own.values()) {
    const level = place(card.step);
    levels[level] = [...(levels[level] ?? []), card];
  }
  const outside = new Map<string, Outside>();
  const ties: Tie[] = [];
  for (const { step } of own.values())
    for (const need of step.needs) {
      if (own.has(need.on)) {
        ties.push({ from: need.on, to: step.id, of: need.of });
        continue;
      }
      const key = outsideKey(need.on, need.of);
      if (!outside.has(key)) {
        const held = planning.holds(step.id)[HOLD_OF[need.of]];
        outside.set(key, {
          key,
          name:
            namedIn(planning.plans, plan.of, need.on)?.text ??
            planning.names.get(need.on) ??
            need.on,
          of: need.of,
          ready: !held.some((hold) => hold.on === need.on),
        });
      }
      ties.push({ from: key, to: step.id, of: need.of });
    }
  const held = planning.holds(plan.of);
  const whole = plan.needs.map(
    (need): Outside => ({
      key: outsideKey(need.on, need.of),
      name: planning.names.get(need.on) ?? need.on,
      of: need.of,
      ready: !held[HOLD_OF[need.of]].some((hold) => hold.on === need.on),
    }),
  );
  const ordered = orderLevels(
    levels.filter(Boolean),
    (card) => card.step.id,
    (card) => card.step.needs.map((need) => need.on),
    (card) => card.number,
  );
  return { levels: ordered, outside: [...outside.values()], whole, ties };
}
