// Lays out cards with a head and rows, and lines from a row or a head to another, through the
// shared elkjs layout: each card is a node whose head and rows are its children, each with a port
// on either side, so that a line starts and ends at its row.
import {
  type EdgeRoute,
  layOut as elkLayOut,
  type LayoutEdge,
  type LayoutNode,
  type Point,
} from "../../../parts/layout/elk.ts";

export interface Box {
  readonly id: string;
  readonly width: number;
  // The height of the head, and of each row under it.
  readonly head: number;
  readonly rows: readonly number[];
  // The column it stands in, counted from the left.
  readonly column: number;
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

// How far a line between two rows of one box reaches out to its left, at most.
const SIDE = 24;

const partId = (end: End) => `${end.box}|${end.row ?? "head"}`;
const portId = (end: End, side: "east" | "west") => `${partId(end)}|${side}`;

function part(end: End, width: number, height: number): LayoutNode {
  return {
    id: partId(end),
    width,
    height,
    ports: [
      { id: portId(end, "east"), side: "east", x: width, y: height / 2 },
      { id: portId(end, "west"), side: "west", x: 0, y: height / 2 },
    ],
  };
}
// A box without rows is one node, which keeps its head's ports.
function nodeOf(box: Box): LayoutNode {
  const head = part({ box: box.id, row: null }, box.width, box.head);
  if (box.rows.length === 0) return { ...head, id: box.id, column: box.column };
  return {
    id: box.id,
    width: box.width,
    height: 0,
    column: box.column,
    children: [
      head,
      ...box.rows.map((height, row) => part({ box: box.id, row }, box.width, height)),
    ],
  };
}
const f = (n: number) => n.toFixed(1);
const at = (point: Point) => `${f(point.x)} ${f(point.y)}`;
// A smooth curve through the points of a route (Catmull-Rom, as cubic curves).
function through(points: readonly Point[]): string {
  const kept = points.filter(
    (point, index) =>
      index === 0 || point.x !== points[index - 1]?.x || point.y !== points[index - 1]?.y,
  );
  const first = kept[0];
  if (!first) return "";
  let d = `M ${at(first)}`;
  for (let index = 1; index < kept.length; index += 1) {
    const [a, b, c, e] = [
      kept[index - 2] ?? kept[index - 1],
      kept[index - 1],
      kept[index],
      kept[index + 1] ?? kept[index],
    ];
    if (!a || !b || !c || !e) continue;
    const one = { x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6 };
    const two = { x: c.x - (e.x - b.x) / 6, y: c.y - (e.y - b.y) / 6 };
    d += ` C ${at(one)}, ${at(two)}, ${at(c)}`;
  }
  return d;
}

// A route as an SVG path: elkjs's spline routes come as cubic curves, their bends in threes; any
// other route is drawn as a smooth curve through its points.
function pathOf(routes: readonly EdgeRoute[]): string {
  return routes
    .map((route) => {
      const points = [...route.bends, route.end];
      if (points.length % 3 !== 0) return through([route.start, ...points]);
      let d = `M ${at(route.start)}`;
      for (let index = 0; index < points.length; index += 3)
        d += ` C ${points
          .slice(index, index + 3)
          .map(at)
          .join(", ")}`;
      return d;
    })
    .join(" ");
}

// A line between two rows of one box, as a bracket on the box's left side.
function bracketOf(top: number, bottom: number, x: number): string {
  const out = Math.min(SIDE, 8 + Math.abs(bottom - top) / 6);
  return `M ${f(x)} ${f(top)} C ${f(x - out)} ${f(top)}, ${f(x - out)} ${f(bottom)}, ${f(x)} ${f(bottom)}`;
}

// Lays out the boxes in their columns. A line to a box further left is given to elkjs turned
// round, from the right of its end to the left of its start, so that it runs between the columns
// instead of round the whole drawing; the lines carry no arrows, so it reads the same. A line
// between two rows of one box is a bracket.
export async function layOut(boxes: readonly Box[], links: readonly Link[]): Promise<Laid> {
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const back = (link: Link) =>
    (byId.get(link.to.box)?.column ?? 0) < (byId.get(link.from.box)?.column ?? 0);
  const across = links.filter((link) => link.from.box !== link.to.box);
  const edges: LayoutEdge[] = across.map((link) =>
    back(link)
      ? { id: link.id, from: portId(link.to, "east"), to: portId(link.from, "west") }
      : { id: link.id, from: portId(link.from, "east"), to: portId(link.to, "west") },
  );
  const laid = await elkLayOut({
    nodes: boxes.map(nodeOf),
    edges,
    padding: { top: 12, left: 12 + SIDE, bottom: 12, right: 12 },
  });
  const place = (id: string) => laid.nodes.get(id);
  const paths = new Map([...laid.edges].map(([id, routes]) => [id, pathOf(routes)]));
  for (const link of links) {
    const from = place(partId(link.from));
    const to = place(partId(link.to));
    if (link.from.box === link.to.box && from && to)
      paths.set(link.id, bracketOf(from.y + from.height / 2, to.y + to.height / 2, from.x));
  }
  return {
    width: laid.width,
    height: laid.height,
    at: new Map(
      boxes.flatMap((box) => {
        const placed = place(box.id);
        return placed ? [[box.id, { x: placed.x, y: placed.y }] as const] : [];
      }),
    ),
    paths,
  };
}
