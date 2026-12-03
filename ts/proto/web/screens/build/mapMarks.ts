// The map of a build: the boxes and lines of its plan's shape of the code, every file open, and
// a box of the names the builder wrote that no plan foresaw; each name of the step marked.
import type { BuildEntry } from "../../../shared/build.ts";
import {
  type AgainstPlan,
  againstPlan,
  type Mark,
  plannedKey,
} from "../../../shared/buildPlanned.ts";
import type { Plan } from "../../../shared/plans.ts";
import type { ShapeGraph } from "../../../shared/shapeMap.ts";
import type { Box } from "../shape/boxes/layout.ts";
import { fileBox, HEAD, mapBoxes, ROW } from "../shape/map/mapBoxes.ts";

export const UNPLANNED_BOX = "unplanned";
const CHAR = 7.2;

// The names the shape of the code plans for one step.
const plannedOf = (plan: Plan, step: string) =>
  plan.shape.files.flatMap((file) =>
    file.things
      .filter((thing) => thing.step === step)
      .map((thing) => ({ path: file.path, name: thing.name, state: thing.state })),
  );

export function builtMap(
  graph: ShapeGraph,
  plan: Plan,
  step: string,
  entries: readonly BuildEntry[],
) {
  const against: AgainstPlan = againstPlan(plannedOf(plan, step), entries);
  const all = mapBoxes(graph, new Set(graph.files.map((file) => file.path)));
  // Names of other plans and outside the code are not built here, and would cost a column.
  const kept = new Set(graph.files.map((file) => fileBox(file.path)));
  const boxes = all.boxes.filter((box) => kept.has(box.id));
  const links = all.links.filter((link) => kept.has(link.from.box) && kept.has(link.to.box));
  const width = Math.round(
    Math.min(300, Math.max(170, ...against.unplanned.map((name) => name.name.length * CHAR + 48))),
  );
  const extra: Box[] =
    against.unplanned.length > 0
      ? [
          {
            id: UNPLANNED_BOX,
            width,
            head: HEAD,
            rows: against.unplanned.map(() => ROW),
            column: 0,
          },
        ]
      : [];
  // The mark of a name of the map, or null for a name of another step.
  const markOf = (key: string): Mark | null => {
    const name = graph.names.get(key);
    if (!name || name.step !== step || name.path === null) return null;
    return against.marks.get(plannedKey({ path: name.path, name: name.name })) ?? null;
  };
  return { against, boxes: [...boxes, ...extra], links, markOf };
}
