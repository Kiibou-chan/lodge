import { createContext } from "preact";
import { useContext } from "preact/hooks";
import type { Plan } from "../../../shared/plans.ts";
import type { ShapeChanges } from "../../../shared/shapeChanges.ts";
import type { ShapeGraph } from "../../../shared/shapeMap.ts";
import type { Lit } from "../../../shared/shapePaths.ts";

// What is picked in a shape: one name, or one line between two names.
export type Pick =
  | { readonly kind: "name"; readonly key: string }
  | { readonly kind: "line"; readonly from: string; readonly to: string; readonly words: string };
// The step whose names stand out: every step, the names no step writes, or one step by its ID.
export type StepPick = "all" | "none" | string;

export interface ShapeState {
  readonly project: string;
  readonly plan: Plan;
  readonly plans: readonly Plan[];
  readonly graph: ShapeGraph;
  readonly pick: Pick | null;
  readonly setPick: (pick: Pick | null) => void;
  readonly step: StepPick;
  readonly setStep: (step: StepPick) => void;
  // The ID of a name's row in the list.
  readonly rowId: (key: string) => string;
  // What serves the contract line picked outside the shape, if one is.
  readonly lit: Lit | null;
  // What changed since the shape's go, where it changed after one.
  readonly changes: ShapeChanges | null;
  // What the plan check found about the names and files, by path and name, where the page shows
  // the check's findings in full elsewhere; null where it does not.
  readonly checked: ReadonlyMap<string, readonly string[]> | null;
}
const Shape = createContext<ShapeState | null>(null);
export const ShapeProvider = Shape.Provider;

export function useShape(): ShapeState {
  const state = useContext(Shape);
  if (!state) throw new Error("useShape is used inside a ShapeView");
  return state;
}

// Whether a name is written by the picked step.
export const inStep = (step: StepPick, of: string | null) =>
  step === "all" || (step === "none" ? of === null : of === step);

// The names that touch the picked one, what it uses and what uses it, and the names that serve
// the contract line picked outside the shape.
export function touching({ graph, pick, lit }: ShapeState): ReadonlySet<string> {
  const near = new Set(lit?.names);
  if (pick?.kind === "line") return near.add(pick.from).add(pick.to);
  for (const line of pick ? graph.lines : [])
    if (line.from === pick?.key) near.add(line.to);
    else if (line.to === pick?.key) near.add(line.from);
  return near;
}
