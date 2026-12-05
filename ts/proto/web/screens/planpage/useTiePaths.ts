import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import type { Tie } from "./lanes.ts";

export const tieId = (tie: Tie) => `${tie.from}>${tie.to}:${tie.of}`;

export interface TiePaths {
  readonly width: number;
  readonly height: number;
  readonly paths: ReadonlyMap<string, string>;
}
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

// Where along a card's edge the n-th of `of` lines meet it, so that lines to one card do not
// share a point.
const along = (box: Box, n: number, of: number) => box.left + (box.width * (n + 1)) / (of + 1);

// A line from the bottom of one card to the top of another, curving between them.
export function pathBetween(from: Box, to: Box, out: [number, number], into: [number, number]) {
  const x1 = along(from, ...out);
  const y1 = from.top + from.height;
  const x2 = along(to, ...into);
  const y2 = to.top;
  const bend = Math.max(24, Math.abs(y2 - y1) / 2);
  return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`;
}

// The lines between the cards in `area` that carry `data-step`, from the cards as drawn: read
// again when the area or any card changes its size, and `key` stands for what else may move them.
export function useTiePaths(
  area: RefObject<HTMLElement | null>,
  ties: readonly Tie[],
  key: string,
): TiePaths | null {
  const [drawn, setDrawn] = useState<TiePaths | null>(null);
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const measure = () => {
      const boxes = new Map<string, Box>();
      for (const card of element.querySelectorAll<HTMLElement>("[data-step]"))
        boxes.set(card.dataset["step"] ?? "", {
          left: card.offsetLeft,
          top: card.offsetTop,
          width: card.offsetWidth,
          height: card.offsetHeight,
        });
      const leaving = (id: string) => ties.filter((tie) => tie.from === id);
      const entering = (id: string) => ties.filter((tie) => tie.to === id);
      const paths = new Map<string, string>();
      for (const tie of ties) {
        const from = boxes.get(tie.from);
        const to = boxes.get(tie.to);
        if (!from || !to) continue;
        const out = leaving(tie.from);
        const into = entering(tie.to);
        paths.set(
          tieId(tie),
          pathBetween(from, to, [out.indexOf(tie), out.length], [into.indexOf(tie), into.length]),
        );
      }
      const next = { width: element.offsetWidth, height: element.offsetHeight, paths };
      setDrawn((now) =>
        now &&
        now.width === next.width &&
        now.height === next.height &&
        [...next.paths].every(([id, path]) => now.paths.get(id) === path) &&
        now.paths.size === next.paths.size
          ? now
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const card of element.querySelectorAll("[data-step]")) observer.observe(card);
    return () => observer.disconnect();
  }, [ties, key]);
  return drawn;
}
