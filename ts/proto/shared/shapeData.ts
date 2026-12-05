// The views of a shape of the code, its data structures that nothing uses, and what each step
// writes.
import type { Plan } from "./plans.ts";
import type { Name, ShapeGraph } from "./shapeMap.ts";

// The map shows once the shape has at least this many lines between names.
const MAP_AT = 3;

// Whether a name is a data structure: of the kind, or with fields.
export const isData = (name: {
  readonly kind: string | null;
  readonly fields: readonly unknown[];
}) => name.kind === "data" || name.kind === "table" || name.fields.length > 0;

// The data structures to draw: this shape's, in the order of its files, then the ones of other
// plans that this shape names.
export function dataNames(graph: ShapeGraph): readonly Name[] {
  const own = graph.files.flatMap((file) =>
    file.names.flatMap((key) => graph.names.get(key) ?? []),
  );
  const others = graph.edge.flatMap((key) => graph.names.get(key) ?? []);
  return [...own, ...others].filter(isData);
}

// This shape's data structures that no name takes, returns, or holds.
export function unusedData(graph: ShapeGraph): readonly Name[] {
  const used = new Set([
    ...graph.lines.filter((line) => line.how !== "uses").map((line) => line.to),
    ...graph.held.map((line) => line.to),
  ]);
  return dataNames(graph).filter((name) => name.side === "own" && !used.has(name.key));
}

export type View = "subparts" | "code" | "map";
// The views of a shape and the one that opens first: the subparts where at least half the rows
// are subparts, else the code. The map shows once the shape has lines to draw.
export function viewsOf(
  graph: ShapeGraph,
  plan: Plan,
): {
  readonly views: readonly View[];
  readonly first: View | null;
} {
  const subparts = plan.steps.filter((step) => step.sub).length;
  const views: View[] = [
    ...(subparts > 0 ? (["subparts"] as const) : []),
    ...(graph.files.length > 0 ? (["code"] as const) : []),
    ...(graph.lines.length >= MAP_AT ? (["map"] as const) : []),
  ];
  const first =
    subparts > 0 && subparts * 2 >= plan.steps.length
      ? "subparts"
      : (views.find((view) => view !== "subparts") ?? views[0] ?? null);
  return { views, first };
}

// Each step of the plan with how many names it writes, and how many names no step writes.
export function stepCounts(plan: Plan, graph: ShapeGraph) {
  const keys = graph.files.flatMap((file) => file.names);
  const count = (step: string | null) =>
    keys.filter((key) => (graph.names.get(key)?.step ?? null) === step).length;
  return {
    steps: plan.steps
      .filter((step) => !step.sub)
      .map((step, at) => ({ id: step.id, name: step.name, number: at + 1, count: count(step.id) })),
    none: count(null),
  };
}
