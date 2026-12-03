import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { type Layout, layOut } from "../../parts/layout/elk.ts";
import { routePath } from "../../parts/layout/routePath.ts";
import type { Lanes } from "./lanes.ts";

// The column of the boxes at the left edge: the needs of the whole plan and of other parts.
const EDGE = 0;
// Below this width the lanes run downwards.
const NARROW = 560;

type Sizes = Readonly<Record<string, { readonly width: number; readonly height: number }>>;
export interface LaneLayout {
  readonly width: number;
  readonly height: number;
  readonly at: ReadonlyMap<string, { readonly x: number; readonly y: number }>;
  readonly paths: ReadonlyMap<string, string>;
  readonly down: boolean;
}
export const tieId = (tie: Lanes["ties"][number]) => `${tie.from}>${tie.to}:${tie.of}`;

// The boxes inside `area` that carry `data-lane`, measured as drawn, laid out by elkjs in the
// columns of `lanes`, with each tie routed between them; null until the first layout is there.
// The boxes keep their size, so only a change of their text, or of the width of `frame` across
// the narrow mark, lays out again.
export function useLaneLayout(
  area: RefObject<HTMLElement | null>,
  frame: RefObject<HTMLElement | null>,
  lanes: Lanes,
  boxes: readonly string[],
) {
  const [sizes, setSizes] = useState<Sizes>({});
  const [down, setDown] = useState(false);
  const [laid, setLaid] = useState<LaneLayout | null>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const measured: Record<string, { width: number; height: number }> = {};
    for (const box of element.querySelectorAll<HTMLElement>("[data-lane]"))
      measured[box.dataset["lane"] ?? ""] = { width: box.offsetWidth, height: box.offsetHeight };
    if (JSON.stringify(measured) !== JSON.stringify(sizes)) setSizes(measured);
  });
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const watcher = new ResizeObserver(() => setDown(element.clientWidth < NARROW));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [frame]);
  const columnOf = new Map(
    lanes.columns.flatMap((column, at) => column.map((card) => [card.step.id, at + 1] as const)),
  );
  const key = JSON.stringify([sizes, lanes.ties, boxes, down]);
  useEffect(() => {
    if (boxes.some((box) => !sizes[box])) return;
    let current = true;
    layOut({
      direction: down ? "down" : "right",
      nodes: boxes.map((id) => ({
        id,
        width: sizes[id]?.width ?? 0,
        height: sizes[id]?.height ?? 0,
        column: columnOf.get(id) ?? EDGE,
      })),
      edges: lanes.ties.map((tie) => ({ id: tieId(tie), from: tie.from, to: tie.to })),
      nodeGap: 20,
      columnGap: 56,
    }).then(
      (made: Layout) => {
        if (!current) return;
        setLaid({
          width: made.width,
          height: made.height,
          at: made.nodes,
          paths: new Map([...made.edges].map(([id, routes]) => [id, routePath(routes)])),
          down,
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
