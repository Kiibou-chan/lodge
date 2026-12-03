// Lays out boxes with rows, and lines from a row or a box's head to another, with elkjs's layered
// layout: boxes stand in columns so that lines run to the right where they can, and the lines are
// curves around the boxes. elkjs is loaded the first time something is laid out.
import type Elk from "./elk.js";
import type { ElkEdge, ElkNode, ElkPoint } from "./elk.js";

export interface Box {
  readonly id: string;
  readonly width: number;
  // The height of the head, and of each row under it.
  readonly head: number;
  readonly rows: readonly number[];
  // The column it stands in, counted from the left; absent where the layout chooses.
  readonly column?: number;
}
// One end of a line: a row of a box, or the box's head where `row` is null.
export interface End {
  readonly box: string;
  readonly row: number | null;
}
export interface Link {
  readonly id: string;
  readonly from: End;
  readonly to: End;
}
export interface Laid {
  readonly width: number;
  readonly height: number;
  readonly at: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  // Each line as an SVG path.
  readonly paths: ReadonlyMap<string, string>;
}

const OPTIONS = {
  "elk.algorithm": "layered",
  "elk.direction": "RIGHT",
  "elk.edgeRouting": "SPLINES",
  // A line that runs against the order the boxes are given in is the one turned round.
  "elk.layered.cycleBreaking.strategy": "MODEL_ORDER",
  "elk.spacing.nodeNode": "28",
  "elk.layered.spacing.nodeNodeBetweenLayers": "72",
  "elk.padding": "[top=12,left=12,bottom=12,right=12]",
};

let elk: Promise<Elk> | null = null;
const loaded = () => {
  elk ??= import("./elk.js").then(({ default: Made }) => new Made());
  return elk;
};

const middle = (box: Box, row: number | null) => {
  if (row === null) return box.head / 2;
  let top = box.head;
  for (const height of box.rows.slice(0, row)) top += height;
  return top + (box.rows[row] ?? 0) / 2;
};
const portId = (end: End, side: "out" | "in") => `${end.box}|${end.row ?? "head"}|${side}`;

function nodeOf(box: Box): ElkNode {
  const ends = [null, ...box.rows.map((_, row) => row)];
  return {
    id: box.id,
    width: box.width,
    height: box.head + box.rows.reduce((sum, height) => sum + height, 0),
    layoutOptions: {
      "elk.portConstraints": "FIXED_POS",
      ...(box.column === undefined ? {} : { "elk.partitioning.partition": String(box.column) }),
    },
    ports: ends.flatMap((row) => [
      {
        id: portId({ box: box.id, row }, "out"),
        x: box.width,
        y: middle(box, row),
        width: 0,
        height: 0,
        layoutOptions: { "elk.port.side": "EAST" },
      },
      {
        id: portId({ box: box.id, row }, "in"),
        x: 0,
        y: middle(box, row),
        width: 0,
        height: 0,
        layoutOptions: { "elk.port.side": "WEST" },
      },
    ]),
  };
}

// An edge's sections as an SVG path: elkjs gives a spline's control points in threes.
function pathOf(edge: ElkEdge): string {
  return (edge.sections ?? [])
    .map((section) => {
      const points: ElkPoint[] = [...(section.bendPoints ?? []), section.endPoint];
      const at = (point: ElkPoint) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
      let d = `M ${at(section.startPoint)}`;
      if (points.length % 3 === 0)
        for (let index = 0; index < points.length; index += 3)
          d += ` C ${points
            .slice(index, index + 3)
            .map(at)
            .join(", ")}`;
      else d += points.map((point) => ` L ${at(point)}`).join("");
      return d;
    })
    .join(" ");
}

// Lays out the boxes, given in the order from left to right that the lines should follow.
export async function layOut(boxes: readonly Box[], links: readonly Link[]): Promise<Laid> {
  const graph = await (await loaded()).layout({
    id: "root",
    layoutOptions: {
      ...OPTIONS,
      "elk.partitioning.activate": String(boxes.some((box) => box.column !== undefined)),
    },
    children: boxes.map(nodeOf),
    edges: links.map((link) => ({
      id: link.id,
      sources: [portId(link.from, "out")],
      targets: [portId(link.to, "in")],
    })),
  });
  return {
    width: graph.width ?? 0,
    height: graph.height ?? 0,
    at: new Map(
      (graph.children ?? []).map((node) => [node.id, { x: node.x ?? 0, y: node.y ?? 0 }]),
    ),
    paths: new Map((graph.edges ?? []).map((edge) => [edge.id, pathOf(edge)])),
  };
}
