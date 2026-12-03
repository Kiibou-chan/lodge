// The trail from a record the step works from to the tests: the contract lines that come from the
// record, the step's row, the names the step writes, and the tests of each name, as nodes in five
// columns and the lines between them.
import type { BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";
import type { EdgeRoute } from "../../parts/layout/elk.ts";
import { testsOf } from "./testLines.ts";

export type TrailKind = "record" | "line" | "row" | "name" | "test";
export const TRAIL_COLUMNS: readonly TrailKind[] = ["record", "line", "row", "name", "test"];
export interface TrailNode {
  readonly id: string;
  readonly kind: TrailKind;
  readonly label: string;
  readonly text: string;
  // For a test: whether it passes; for a name: whether the builder wrote it.
  readonly state?: string;
}
interface TrailEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

export function trailOf(
  view: BuildView,
  plan: Plan,
  step: Step,
  record: { readonly id: string; readonly text: string },
) {
  const nodes: TrailNode[] = [
    { id: `record:${record.id}`, kind: "record", label: "Record", text: record.text },
  ];
  const edges: TrailEdge[] = [];
  const tie = (from: string, to: string) => edges.push({ id: `${from}>${to}`, from, to });
  const rowId = `row:${step.id}`;
  nodes.push({ id: rowId, kind: "row", label: "Step", text: step.name });
  const ofStep = new Set(step.lines.filter((each) => each.part === undefined).map((l) => l.line));
  plan.contract.lines.forEach((line, at) => {
    if (!line.from.includes(record.id)) return;
    const id = `line:${at + 1}`;
    nodes.push({ id, kind: "line", label: `Line ${at + 1}`, text: line.text });
    tie(`record:${record.id}`, id);
    if (ofStep.has(at + 1)) tie(id, rowId);
  });
  if (!edges.some((edge) => edge.to === rowId)) tie(`record:${record.id}`, rowId);
  const tests = testsOf(view);
  const named = new Set(tests.map((test) => test.thing));
  const names = [
    ...plan.shape.files.flatMap((file) =>
      file.things.filter((thing) => thing.step === step.id).map((thing) => thing.name),
    ),
    ...[...named].filter((name): name is string => name !== null),
  ];
  for (const name of new Set(names)) {
    const id = `name:${name}`;
    nodes.push({ id, kind: "name", label: "Name", text: name });
    tie(rowId, id);
  }
  for (const test of tests) {
    const id = `test:${test.name}`;
    nodes.push({ id, kind: "test", label: "Test", text: test.name, state: test.state });
    if (test.thing !== null) tie(`name:${test.thing}`, id);
  }
  return { nodes, edges };
}

const f = (n: number) => n.toFixed(1);
// A route as an SVG path: spline bends come in threes, each two control points and an end.
export function routePath(routes: readonly EdgeRoute[]): string {
  return routes
    .map((route) => {
      const points = [...route.bends, route.end];
      const d = `M ${f(route.start.x)} ${f(route.start.y)}`;
      if (points.length % 3 !== 0)
        return `${d} ${points.map((point) => `L ${f(point.x)} ${f(point.y)}`).join(" ")}`;
      let curve = d;
      for (let at = 0; at < points.length; at += 3)
        curve += ` C ${points
          .slice(at, at + 3)
          .map((point) => `${f(point.x)} ${f(point.y)}`)
          .join(", ")}`;
      return curve;
    })
    .join(" ");
}
