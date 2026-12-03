// Lays out cards with a head and rows, and lines from a row or a head to another, through the
// shared elkjs layout: each card is a node whose head and rows are its children, each with a port
// on either side, so that a line starts and ends at its row. Lines that end at the same place
// from the same side run as one trunk from a junction beside the nearest of their starts.

import { curveThrough, loopOf } from "../../../parts/drawing/routes.ts";
import {
  layOut as elkLayOut,
  type LayoutEdge,
  type LayoutNode,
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
// One drawn stroke: a whole line, a trunk that several lines share, or one line's branch to its
// trunk. `head` says which end of the path is at the end of the lines it stands for, and `tail`
// which end is at their start; null where that end is a junction.
export interface Stroke {
  readonly id: string;
  readonly d: string;
  readonly links: readonly string[];
  readonly head: "start" | "end" | null;
  readonly tail: "start" | "end" | null;
}
export interface Laid {
  readonly width: number;
  readonly height: number;
  readonly at: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  readonly strokes: readonly Stroke[];
}

// How far a line between two rows of one column reaches out to its side, at most.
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
// A box without rows is one node, which keeps its head's ports. Boxes stand in the even columns
// of the layout, junctions in the odd ones between them.
function nodeOf(box: Box): LayoutNode {
  const head = part({ box: box.id, row: null }, box.width, box.head);
  if (box.rows.length === 0) return { ...head, id: box.id, column: box.column * 2 };
  return {
    id: box.id,
    width: box.width,
    height: 0,
    column: box.column * 2,
    children: [
      head,
      ...box.rows.map((height, row) => part({ box: box.id, row }, box.width, height)),
    ],
  };
}

interface Plan {
  readonly nodes: LayoutNode[];
  readonly edges: LayoutEdge[];
  readonly strokes: Omit<Stroke, "d">[];
}

// The edges to give elkjs for the lines between columns. A line to a box further left is given
// turned round, from the right of its end to the left of its start, so that it runs between the
// columns instead of round the whole drawing.
function planOf(boxes: readonly Box[], links: readonly Link[]): Plan {
  const column = new Map(boxes.map((box) => [box.id, box.column]));
  const col = (end: End) => column.get(end.box) ?? 0;
  const groups = new Map<string, Link[]>();
  for (const link of links) {
    if (col(link.from) === col(link.to)) continue;
    const key = `${partId(link.to)}|${col(link.to) < col(link.from) ? "back" : "on"}`;
    groups.set(key, [...(groups.get(key) ?? []), link]);
  }
  const plan: Plan = { nodes: boxes.map(nodeOf), edges: [], strokes: [] };
  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const back = col(first.to) < col(first.from);
    if (group.length === 1) {
      plan.edges.push(
        back
          ? { id: first.id, from: portId(first.to, "east"), to: portId(first.from, "west") }
          : { id: first.id, from: portId(first.from, "east"), to: portId(first.to, "west") },
      );
      plan.strokes.push({
        id: first.id,
        links: [first.id],
        head: back ? "start" : "end",
        tail: back ? "end" : "start",
      });
      continue;
    }
    const starts = group.map((link) => col(link.from));
    const junction = `junction|${key}`;
    const nearest = back ? Math.min(...starts) * 2 - 1 : Math.max(...starts) * 2 + 1;
    plan.nodes.push({ id: junction, width: 1, height: 1, column: nearest });
    const trunk = `trunk|${key}`;
    plan.edges.push(
      back
        ? { id: trunk, from: portId(first.to, "east"), to: junction }
        : { id: trunk, from: junction, to: portId(first.to, "west") },
    );
    plan.strokes.push({
      id: trunk,
      links: group.map((link) => link.id),
      head: back ? "start" : "end",
      tail: null,
    });
    for (const link of group) {
      plan.edges.push(
        back
          ? { id: link.id, from: junction, to: portId(link.from, "west") }
          : { id: link.id, from: portId(link.from, "east"), to: junction },
      );
      plan.strokes.push({
        id: link.id,
        links: [link.id],
        head: null,
        tail: back ? "end" : "start",
      });
    }
  }
  return plan;
}

// Lays out the boxes in their columns. A line between two rows of one column is a loop on the
// left side of the column, for one box, or on its right, between two boxes.
export async function layOut(boxes: readonly Box[], links: readonly Link[]): Promise<Laid> {
  const plan = planOf(boxes, links);
  const laid = await elkLayOut({
    nodes: plan.nodes,
    edges: plan.edges,
    routing: "polyline",
    padding: { top: 12, left: 12 + SIDE, bottom: 12, right: 12 + SIDE },
  });
  const place = (id: string) => laid.nodes.get(id);
  const strokes: Stroke[] = plan.strokes.map((stroke) => ({
    ...stroke,
    d: (laid.edges.get(stroke.id) ?? [])
      .map((route) => curveThrough([route.start, ...route.bends, route.end]))
      .join(" "),
  }));
  const column = new Map(boxes.map((box) => [box.id, box.column]));
  for (const link of links) {
    const from = place(partId(link.from));
    const to = place(partId(link.to));
    if (!from || !to || column.get(link.from.box) !== column.get(link.to.box)) continue;
    const same = link.from.box === link.to.box;
    const x = same ? from.x : Math.max(from.x + from.width, to.x + to.width);
    strokes.push({
      id: link.id,
      links: [link.id],
      d: loopOf(from.y + from.height / 2, to.y + to.height / 2, x, same ? -SIDE : SIDE),
      head: "end",
      tail: "start",
    });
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
    strokes,
  };
}
