// A plan's subparts as the page draws them: each with how far it is, the stage it stands in by
// what it needs of the others, what crosses between two of them, and which subpart carries each
// line of the plan's contract.
import type { NeedOf } from "./planCalls.ts";
import type { Plan, Step } from "./plans.ts";
import { columnsOf, shapeGraph } from "./shapeMap.ts";

export interface SubCard {
  readonly step: Step;
  // Its own plan, once it is started.
  readonly plan: Plan | null;
  // The steps at any depth under it, how many of them are built, and its own subparts.
  readonly steps: number;
  readonly built: number;
  readonly subparts: number;
  // Counted from 0, from the subparts that need nothing of the others.
  readonly stage: number;
}
// What one subpart gives another: what the other needs of it, and the names of its shape that the
// other's shape uses.
export interface Crossing {
  readonly from: string;
  readonly to: string;
  readonly needs: readonly NeedOf[];
  readonly names: readonly string[];
}
export interface Carried {
  readonly line: number;
  readonly text: string;
  // The rows that carry it, with the part of the line each does where it does only a part.
  readonly by: readonly { readonly row: Step; readonly part: string | null }[];
}
export interface Subparts {
  readonly cards: readonly SubCard[];
  readonly crossings: readonly Crossing[];
  readonly carried: readonly Carried[];
}

// Every plan at or under a plan, by its ID.
function treeOf(of: string, plans: readonly Plan[]): readonly Plan[] {
  const own = plans.find((plan) => plan.of === of);
  if (!own) return [];
  return [
    own,
    ...plans.filter((plan) => plan.parent === of).flatMap((plan) => treeOf(plan.of, plans)),
  ];
}

export function subpartsOf(plan: Plan, plans: readonly Plan[]): Subparts {
  const subs = plan.steps.filter((step) => step.sub);
  const trees = new Map(subs.map((sub) => [sub.id, treeOf(sub.id, plans)]));
  // The subpart a plan or a row belongs to, if it is under one.
  const owner = new Map<string, string>();
  for (const [sub, tree] of trees)
    for (const each of tree) {
      owner.set(each.of, sub);
      for (const row of each.steps) owner.set(row.id, sub);
    }
  for (const sub of subs) owner.set(sub.id, sub.id);
  const crossings = new Map<string, { needs: Set<NeedOf>; names: Set<string> }>();
  const cross = (from: string, to: string) => {
    const key = `${from}>${to}`;
    const kept = crossings.get(key) ?? { needs: new Set(), names: new Set() };
    crossings.set(key, kept);
    return kept;
  };
  for (const sub of subs) {
    const tree = trees.get(sub.id) ?? [];
    for (const row of [sub, ...tree.flatMap((each) => each.steps)])
      for (const need of row.needs) {
        const from = owner.get(need.on);
        if (from && from !== sub.id) cross(from, sub.id).needs.add(need.of);
      }
    for (const each of tree) {
      if (each.shape.files.length === 0) continue;
      for (const name of shapeGraph(each, plans).names.values()) {
        const from = name.plan ? owner.get(name.plan) : undefined;
        if (name.side === "other" && from && from !== sub.id)
          cross(from, sub.id).names.add(name.bare);
      }
    }
  }
  const edges = [...crossings.keys()].map((key) => key.split(">") as [string, string]);
  const stage = columnsOf(
    subs.map((sub) => sub.id),
    edges,
  );
  const cards = subs.map((step): SubCard => {
    const tree = trees.get(step.id) ?? [];
    const rows = tree.flatMap((each) => each.steps.filter((row) => !row.sub));
    return {
      step,
      plan: tree[0] ?? null,
      steps: rows.length,
      built: rows.filter((row) => row.state === "built").length,
      subparts: tree[0]?.steps.filter((row) => row.sub).length ?? 0,
      stage: stage.get(step.id) ?? 0,
    };
  });
  return {
    cards,
    crossings: [...crossings].map(([key, { needs, names }]) => {
      const [from = "", to = ""] = key.split(">");
      return { from, to, needs: [...needs], names: [...names] };
    }),
    carried: plan.contract.lines.map((line, at) => ({
      line: at + 1,
      text: line.text,
      by: plan.steps.flatMap((row) => {
        const found = row.lines.find((each) => each.line === at + 1);
        return found ? [{ row, part: found.part ?? null }] : [];
      }),
    })),
  };
}
