import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { pathOf } from "../../parts/drawing/routes.ts";
import { type Layout, type LayoutEdge, type LayoutInput, layOut } from "../../parts/layout/elk.ts";
import { alignRows } from "./alignRows.ts";
import type { Lanes } from "./lanes.ts";

// The box of the needs of the whole plan.
export const WHOLE = "whole-plan";
// Room around the drawing and between the cards of a row, and between rows.
const PADDING = 12;
const CARD_GAP = 16;
const ROW_GAP = 48;
// A card's width before it is measured.
const CARD = 240;

export type Sizes = Readonly<Record<string, { readonly width: number; readonly height: number }>>;
export interface LaneLayout {
  readonly width: number;
  readonly height: number;
  readonly at: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  readonly paths: ReadonlyMap<string, string>;
}
export const tieId = (tie: Lanes["ties"][number]) => `${tie.from}>${tie.to}:${tie.of}`;

// The boxes of the map, top to bottom: what the plan and its steps need of other parts, then one
// group for each level of steps.
export const groupsOf = (lanes: Lanes): readonly (readonly string[])[] => [
  [...(lanes.whole.length > 0 ? [WHOLE] : []), ...lanes.outside.map((need) => need.key)],
  ...lanes.levels.map((level) => level.map((card) => card.step.id)),
];

// A group in as few equal rows as the room allows: no row has more boxes than fit across.
export function inRows<T>(group: readonly T[], across: number): T[][] {
  if (group.length === 0) return [];
  const rows = Math.ceil(group.length / Math.max(1, across));
  const size = Math.ceil(group.length / rows);
  return Array.from({ length: rows }, (_, at) => group.slice(at * size, (at + 1) * size));
}

// The rows of the map for a room: each group in as many rows as the room needs; null while the
// room is not measured.
export function rowsFor(
  groups: readonly (readonly string[])[],
  sizes: Sizes,
  room: number,
): string[][] | null {
  if (room <= 0) return null;
  const widest = Math.max(CARD, ...Object.values(sizes).map((size) => size.width));
  const across = Math.floor((room - 2 * PADDING + CARD_GAP) / (widest + CARD_GAP));
  return groups.flatMap((group) => inRows(group, across));
}

// What the layout is given: each row a partition of its own, in the order given, with no box laid
// apart from the rows.
export function layoutInput(
  rows: readonly (readonly string[])[],
  sizes: Sizes,
  edges: readonly LayoutEdge[],
): LayoutInput {
  return {
    direction: "down",
    nodes: rows.flatMap((row, at) =>
      row.map((id) => ({
        id,
        width: sizes[id]?.width ?? 0,
        height: sizes[id]?.height ?? 0,
        column: at,
      })),
    ),
    edges,
    apart: false,
    padding: { top: PADDING, left: PADDING, bottom: PADDING, right: PADDING },
    nodeGap: CARD_GAP,
    columnGap: ROW_GAP,
  };
}

// The boxes inside `area` that carry `data-lane`, measured as drawn, laid out by elkjs one row
// below the other with each tie routed between them; null until the first layout is there. A
// level of steps with more of them than fit across `room` goes on in further rows. The boxes keep
// their size, so only a change of their text or of the room lays out again; nothing is laid out
// while the room is not measured.
export function useLaneLayout(area: RefObject<HTMLElement | null>, lanes: Lanes, room: number) {
  const [sizes, setSizes] = useState<Sizes>({});
  const [laid, setLaid] = useState<LaneLayout | null>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const measured: Record<string, { width: number; height: number }> = {};
    for (const box of element.querySelectorAll<HTMLElement>("[data-lane]"))
      measured[box.dataset["lane"] ?? ""] = { width: box.offsetWidth, height: box.offsetHeight };
    if (JSON.stringify(measured) !== JSON.stringify(sizes)) setSizes(measured);
  });
  const groups = groupsOf(lanes);
  const rows = rowsFor(groups, sizes, room);
  const key = JSON.stringify([sizes, lanes.ties, rows]);
  useEffect(() => {
    if (!rows || rows.flat().some((box) => !sizes[box])) return;
    let current = true;
    const edges = lanes.ties.map((tie) => ({ id: tieId(tie), from: tie.from, to: tie.to }));
    layOut(layoutInput(rows, sizes, edges)).then(
      (laidOut: Layout) => {
        if (!current) return;
        const made = alignRows(laidOut, rows, edges);
        setLaid({
          width: made.width,
          height: made.height,
          at: made.nodes,
          paths: new Map([...made.edges].map(([id, routes]) => [id, pathOf(routes)])),
        });
      },
      () => {
        if (current) setLaid(null);
      },
    );
    return () => {
      current = false;
    };
  }, [key]);
  return laid;
}
