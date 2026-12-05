import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import type { Tie } from "./lanes.ts";
import { type Box, pathBetween } from "./tieRoute.ts";

export const tieId = (tie: Tie) => `${tie.from}>${tie.to}:${tie.of}`;

export interface TiePaths {
  readonly width: number;
  readonly height: number;
  readonly paths: ReadonlyMap<string, string>;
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
          pathBetween(
            boxes,
            tie.from,
            tie.to,
            [out.indexOf(tie), out.length],
            [into.indexOf(tie), into.length],
          ),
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
