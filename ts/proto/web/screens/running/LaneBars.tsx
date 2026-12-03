import type { Bar } from "../../api/lanes.ts";
import { clock, type Window, xOf } from "./window.ts";

export const LANE_H = 52;
const BAR_H = 16;
const MIN_W = 4;

interface Props {
  readonly bars: readonly Bar[];
  readonly y: number;
  readonly window: Window;
  readonly width: number;
  readonly now: number;
  // The bar of this lane that is open, by its place in `bars`.
  readonly chosen: number | null;
  readonly onPick: (index: number) => void;
}

const KIND_WORDS = { work: "Worked", author: "Waited for you", session: "Waited for a session" };
// What a bar says to a screen reader and in its tooltip.
const labelOf = (bar: Bar) =>
  `${bar.kind === "work" ? bar.text : `${KIND_WORDS[bar.kind]}: ${bar.text}`}, ${clock(bar.from)} to ${bar.to === null ? "now" : clock(bar.to)}`;

// Where a bar sits on the track, cut to the window; null where it is outside.
export function spanOf(bar: Bar, window: Window, width: number, now: number) {
  const from = Date.parse(bar.from);
  const to = bar.to === null ? now : Date.parse(bar.to);
  if (to < window.from || from > window.to) return null;
  const x = Math.max(-2, xOf(from, window, width));
  const end = Math.min(width + 2, xOf(to, window, width));
  return { x, w: Math.max(MIN_W, end - x) };
}

// The bars of one lane: what waited first, and the work over it. A check is a point in time, so
// it shows as a dot.
export function LaneBars({ bars, y, window, width, now, chosen, onPick }: Props) {
  const mid = y + LANE_H / 2;
  const order = bars
    .map((bar, index) => ({ bar, index }))
    .sort((a, b) => Number(a.bar.kind === "work") - Number(b.bar.kind === "work"));
  return (
    <g>
      {order.map(({ bar, index }) => {
        const placed = spanOf(bar, window, width, now);
        if (!placed) return null;
        const pick = () => onPick(index);
        const point = bar.kind === "work" && bar.to === bar.from;
        const shape = point ? (
          <circle cx={placed.x} cy={mid} r={5} class="lane-dot" />
        ) : (
          <rect
            x={placed.x}
            y={mid - BAR_H / 2}
            width={placed.w}
            height={BAR_H}
            rx={3}
            class={`lane-bar lane-${bar.kind}${bar.to === null ? " lane-open" : ""}`}
          />
        );
        return (
          // biome-ignore lint/a11y/useSemanticElements: an SVG shape cannot be a button element
          <g
            key={`${bar.kind}-${bar.from}-${index}`}
            role="button"
            tabIndex={0}
            aria-label={labelOf(bar)}
            aria-pressed={chosen === index}
            class={chosen === index ? "lane-pick on" : "lane-pick"}
            onClick={pick}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                pick();
              }
            }}
          >
            <title>{labelOf(bar)}</title>
            {shape}
          </g>
        );
      })}
    </g>
  );
}
