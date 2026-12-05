import type { NeedOf } from "../../../shared/planCalls.ts";
import type { Plan, Planning, Step } from "../../../shared/plans.ts";

export interface LaneCard {
  readonly step: Step;
  // Its number in the plan's steps.
  readonly number: number;
}
// Something of another part or plan that a plan needs, with whether it is there.
export interface Outside {
  readonly key: string;
  readonly name: string;
  readonly of: NeedOf;
  readonly ready: boolean;
}
// A need drawn as a line: from the step needed to the step needing it.
export interface Tie {
  readonly from: string;
  readonly to: string;
  readonly of: NeedOf;
}
export interface Lanes {
  // The steps in rows, top to bottom: each stands in the row after the last row of a step of this
  // plan it needs, and the steps of one row can be built at the same time. A row is in number
  // order.
  readonly rows: readonly (readonly LaneCard[])[];
  // What the whole plan needs of other parts, which every step waits for.
  readonly whole: readonly Outside[];
  // The needs among the steps of this plan, less each that the step's other needs imply.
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

// Every step a step waits for, through the steps it needs and the ones they need in turn.
function reach(needs: ReadonlyMap<string, readonly string[]>, from: string): Set<string> {
  const seen = new Set<string>();
  const pending = [...(needs.get(from) ?? [])];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (seen.has(next)) continue;
    seen.add(next);
    pending.push(...(needs.get(next) ?? []));
  }
  return seen;
}

// The steps of a plan laid out by what they wait for, with their needs as ties.
export function lanesOf(planning: Planning, plan: Plan): Lanes {
  const own = new Map(plan.steps.map((step, at) => [step.id, { step, number: at + 1 }]));
  const levelOf = new Map<string, number>();
  const placing = new Set<string>();
  const place = (step: Step): number => {
    const known = levelOf.get(step.id);
    if (known !== undefined) return known;
    // A ring of steps is refused by the server; this keeps a page from looping on an old one.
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
  const rows: LaneCard[][] = [];
  for (const card of own.values()) {
    const level = place(card.step);
    rows[level] = [...(rows[level] ?? []), card];
  }
  const needs = new Map(
    [...own.values()].map(({ step }) => [
      step.id,
      step.needs.filter((need) => own.has(need.on)).map((need) => need.on),
    ]),
  );
  const ties: Tie[] = [];
  for (const { step } of own.values()) {
    const implied = new Set((needs.get(step.id) ?? []).flatMap((on) => [...reach(needs, on)]));
    for (const need of step.needs)
      if (own.has(need.on) && !implied.has(need.on))
        ties.push({ from: need.on, to: step.id, of: need.of });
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
  return { rows: rows.filter(Boolean), whole, ties };
}
