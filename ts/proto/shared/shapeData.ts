// The data structures of a shape of the code, which views of it show, and what each step writes.
import type { Plan } from "./plans.ts";
import type { Name, ShapeGraph } from "./shapeMap.ts";

// The map shows once the shape has at least this many lines between names.
const MAP_AT = 3;

const isData = (name: Name) =>
  name.kind === "data" || name.kind === "table" || name.fields.length > 0;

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

export type View = "map" | "data" | "paths";
// The views beside the list that a shape has, and the one that opens first: the data view where
// most of the shape's names are data, else the map.
export function viewsOf(
  graph: ShapeGraph,
  entries: number,
): {
  readonly views: readonly View[];
  readonly first: View | null;
} {
  const data = dataNames(graph).filter((name) => name.side === "own").length;
  const own = graph.files.reduce((sum, file) => sum + file.names.length, 0);
  const views: View[] = [
    ...(graph.lines.length >= MAP_AT ? ["map" as const] : []),
    ...(data > 0 ? ["data" as const] : []),
    ...(entries > 0 && graph.reported ? ["paths" as const] : []),
  ];
  const first = data * 2 >= own && views.includes("data") ? "data" : (views[0] ?? null);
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
