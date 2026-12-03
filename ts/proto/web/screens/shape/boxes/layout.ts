// Lays out cards with a head and rows, and lines from a row or a head to another, through the
// shared elkjs layout: each card is a node with a port on either side of its head and of each row,
// so that a line starts and ends at its row. Lines that share an end run as one trunk for most of
// their way.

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

// Where a part of a box (its head, or a row) stands, from the box's top.
export function partOf(box: Box, row: number | null) {
  if (row === null) return { y: 0, height: box.head };
  const above = box.rows.slice(0, row).reduce((sum, height) => sum + height, 0);
  return { y: box.head + above, height: box.rows[row] ?? 0 };
}

// Boxes stand in the even columns of the layout, junctions in the odd ones between them.
function nodeOf(box: Box): LayoutNode {
  const ends: End[] = [
    { box: box.id, row: null },
    ...box.rows.map((_, row) => ({ box: box.id, row })),
  ];
  return {
    id: box.id,
    width: box.width,
    height: box.rows.reduce((sum, height) => sum + height, box.head),
    column: box.column * 2,
    ports: ends.flatMap((end) => {
      const { y, height } = partOf(box, end.row);
      return (["east", "west"] as const).map((side) => ({
        id: portId(end, side),
        side,
        x: side === "east" ? box.width : 0,
        y: y + height / 2,
      }));
    }),
  };
}

interface Plan {
  readonly nodes: LayoutNode[];
  readonly edges: LayoutEdge[];
  readonly strokes: Omit<Stroke, "d">[];
}

// The lines of a group by the row at one of their ends.
function byEnd(group: readonly Link[], end: (link: Link) => End) {
  const ends = new Map<string, { end: End; links: string[] }>();
  for (const link of group) {
    const kept = ends.get(partId(end(link))) ?? { end: end(link), links: [] };
    kept.links.push(link.id);
    ends.set(partId(end(link)), kept);
  }
  return [...ends.values()];
}

// The edges to give elkjs for the lines between columns, all running from left to right: a line
// to a box further left is given turned round, from the right of its end to the left of its start,
// so that it runs between the columns instead of round the whole drawing. Lines to one row join
// at a junction beside the nearest of their starts. Lines back from one box to another run as one
// trunk between a junction beside each box.
function planOf(boxes: readonly Box[], links: readonly Link[]): Plan {
  const column = new Map(boxes.map((box) => [box.id, box.column]));
  const col = (end: End) => column.get(end.box) ?? 0;
  const groups = new Map<string, Link[]>();
  for (const link of links) {
    if (col(link.from) === col(link.to)) continue;
    const key =
      col(link.to) < col(link.from)
        ? `back|${link.from.box}|${link.to.box}`
        : `on|${partId(link.to)}`;
    groups.set(key, [...(groups.get(key) ?? []), link]);
  }
  const plan: Plan = { nodes: boxes.map(nodeOf), edges: [], strokes: [] };
  const draw = (id: string, from: string, to: string, stroke: Omit<Stroke, "d" | "id">) => {
    plan.edges.push({ id, from, to });
    plan.strokes.push({ id, ...stroke });
  };
  const junction = (id: string, at: number) => {
    plan.nodes.push({ id, width: 1, height: 1, column: at });
    return id;
  };
  for (const [key, group] of groups) {
    const first = group[0];
    if (!first) continue;
    const all = group.map((link) => link.id);
    const back = key.startsWith("back");
    if (group.length === 1) {
      if (back)
        draw(first.id, portId(first.to, "east"), portId(first.from, "west"), {
          links: all,
          head: "start",
          tail: "end",
        });
      else
        draw(first.id, portId(first.from, "east"), portId(first.to, "west"), {
          links: all,
          head: "end",
          tail: "start",
        });
      continue;
    }
    if (!back) {
      const near = junction(
        `junction|${key}`,
        Math.max(...group.map((link) => col(link.from))) * 2 + 1,
      );
      draw(`trunk|${key}`, near, portId(first.to, "west"), { links: all, head: "end", tail: null });
      for (const from of byEnd(group, (link) => link.from))
        draw(`branch|${key}|${partId(from.end)}`, portId(from.end, "east"), near, {
          links: from.links,
          head: null,
          tail: "start",
        });
      continue;
    }
    const target = junction(`junction|${key}|to`, col(first.to) * 2 + 1);
    const source =
      col(first.from) - col(first.to) > 1
        ? junction(`junction|${key}|from`, col(first.from) * 2 - 1)
        : target;
    if (source !== target)
      draw(`trunk|${key}`, target, source, { links: all, head: null, tail: null });
    for (const to of byEnd(group, (link) => link.to))
      draw(`branch|${key}|${partId(to.end)}`, portId(to.end, "east"), target, {
        links: to.links,
        head: "start",
        tail: null,
      });
    for (const from of byEnd(group, (link) => link.from))
      draw(`branch|${key}|${partId(from.end)}`, source, portId(from.end, "west"), {
        links: from.links,
        head: null,
        tail: "end",
      });
  }
  return plan;
}

// Lays out the boxes in their columns. A line between two rows of one box is a loop on its left
// side, and a line between two boxes of one column a loop on the column's right. A band of a
// larger drawing starts `top` further down, and keeps a box no line joins in its column instead
// of beside the rest.
export async function layOut(
  boxes: readonly Box[],
  links: readonly Link[],
  band?: { readonly top: number },
): Promise<Laid> {
  const plan = planOf(boxes, links);
  const top = band?.top ?? 0;
  const laid = await elkLayOut({
    nodes: plan.nodes,
    edges: plan.edges,
    routing: "polyline",
    apart: band === undefined,
    padding: { top: 12 + top, left: 12 + SIDE, bottom: 12, right: 12 + SIDE },
  });
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const place = (end: End) => {
    const box = byId.get(end.box);
    const placed = laid.nodes.get(end.box);
    if (!box || !placed) return undefined;
    const { y, height } = partOf(box, end.row);
    return { x: placed.x, y: placed.y + y, width: placed.width, height };
  };
  const strokes: Stroke[] = plan.strokes.map((stroke) => ({
    ...stroke,
    d: (laid.edges.get(stroke.id) ?? [])
      .map((route) => curveThrough([route.start, ...route.bends, route.end]))
      .join(" "),
  }));
  for (const link of links) {
    const from = place(link.from);
    const to = place(link.to);
    if (!from || !to || byId.get(link.from.box)?.column !== byId.get(link.to.box)?.column) continue;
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
        const placed = laid.nodes.get(box.id);
        return placed ? [[box.id, { x: placed.x, y: placed.y }] as const] : [];
      }),
    ),
    strokes,
  };
}
