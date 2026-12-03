import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { type Box, curve } from "./curve.ts";
import type { Tie } from "./lanes.ts";

export interface Drawn {
  readonly tie: Tie;
  readonly d: string;
}

// The lines between the boxes inside `area` that carry `data-lane` with a tie's ends, measured
// after layout and again whenever the area changes size, as cards wrap on a narrower screen.
export function useTieLines(
  area: RefObject<HTMLElement | null>,
  ties: readonly Tie[],
): { readonly lines: readonly Drawn[]; readonly width: number; readonly height: number } {
  const [drawn, setDrawn] = useState({ lines: [] as readonly Drawn[], width: 0, height: 0 });
  const key = ties.map((tie) => `${tie.from}>${tie.to}:${tie.of}`).join();
  useLayoutEffect(() => {
    const element = area.current;
    if (!element) return;
    const measure = () => {
      const origin = element.getBoundingClientRect();
      const boxOf = (lane: string): Box | null => {
        const found = element.querySelector(`[data-lane="${CSS.escape(lane)}"]`);
        if (!found) return null;
        const rect = found.getBoundingClientRect();
        return {
          left: rect.left - origin.left,
          right: rect.right - origin.left,
          top: rect.top - origin.top,
          bottom: rect.bottom - origin.top,
        };
      };
      const lines = ties.flatMap((tie) => {
        const [from, to] = [boxOf(tie.from), boxOf(tie.to)];
        return from && to ? [{ tie, d: curve(from, to) }] : [];
      });
      setDrawn({ lines, width: element.scrollWidth, height: element.scrollHeight });
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [area, key]);
  return drawn;
}
