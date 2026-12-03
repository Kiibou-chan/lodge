import { useRef } from "preact/hooks";
import { Link } from "wouter-preact";
import type { Bar, Lane } from "../../api/lanes.ts";
import { ProjectMark } from "../../parts/mark/ProjectMark.tsx";
import { useWidth } from "../../parts/useWidth.ts";
import { labelOf } from "../../state/marks.ts";
import { LANE_H, LaneBars, spanOf } from "./LaneBars.tsx";
import { lanePath } from "./paths.ts";
import { tickLabel, ticksOf, type Window, xOf } from "./window.ts";

const PROJECT_H = 30;
// A row of the chart: a project's heading where all projects show, or a lane.
export type Row =
  | { readonly kind: "project"; readonly project: string }
  | { readonly kind: "lane"; readonly lane: Lane };
export interface Chosen {
  readonly lane: string;
  readonly bar: number;
}
interface Props {
  readonly rows: readonly Row[];
  readonly window: Window;
  readonly now: number;
  readonly chosen: Chosen | null;
  readonly lit: string | null;
  readonly onPick: (chosen: Chosen) => void;
  // Moves the window so that it ends at this time.
  readonly onPan: (end: number) => void;
}

// The kind of a plan's lane, before its state; the chat and the checks are named by it already.
const KIND_WORDS = { chat: "", checks: "", planning: "Planning · ", building: "Builder · " };
const heightOf = (row: Row) => (row.kind === "project" ? PROJECT_H : LANE_H);
// The top of each row, and the whole height.
function layout(rows: readonly Row[]) {
  const tops: number[] = [];
  let y = 0;
  for (const row of rows) {
    tops.push(y);
    y += heightOf(row);
  }
  return { tops, height: y };
}

// A curved dashed line from a lane that waits to the lane it waits for.
function links(
  rows: readonly Row[],
  tops: readonly number[],
  window: Window,
  width: number,
  now: number,
) {
  const middle = new Map(
    rows.flatMap((row, index) =>
      row.kind === "lane" ? [[row.lane.key, (tops[index] ?? 0) + LANE_H / 2] as const] : [],
    ),
  );
  return rows.flatMap((row, index) => {
    if (row.kind !== "lane") return [];
    return row.lane.bars.flatMap((bar: Bar) => {
      if (bar.kind !== "session" || bar.to !== null) return [];
      const placed = spanOf(bar, window, width, now);
      const target = middle.get(bar.on);
      if (!placed || target === undefined) return [];
      const y = (tops[index] ?? 0) + LANE_H / 2;
      const x = Math.max(0, placed.x);
      const bend = (y + target) / 2;
      const to = Math.max(0, x - 18);
      return [
        <path
          key={`${row.lane.key}-${bar.on}`}
          class="lane-link"
          d={`M ${x} ${y} C ${x} ${bend}, ${to} ${bend}, ${to} ${target}`}
        />,
      ];
    });
  });
}

// Every lane as a row: its name and how it stands at the left, its bars over time at the right.
export function LaneChart({ rows, window, now, chosen, lit, onPick, onPan }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const width = useWidth(box);
  const { tops, height } = layout(rows);
  const drag = useRef<{ x: number; end: number } | null>(null);
  const nowX = xOf(now, window, width);
  const span = window.to - window.from;
  return (
    <div class="lanes">
      <ol class="lane-names">
        <li class="lane-axis-gap" aria-hidden="true" />
        {rows.map((row) =>
          row.kind === "project" ? (
            <li key={`p-${row.project}`} class="lane-project">
              <ProjectMark project={row.project} small />
              <span>{labelOf(row.project)}</span>
            </li>
          ) : (
            <li
              key={row.lane.key}
              class={`lane-name${lit === row.lane.key ? " lit" : ""}`}
              data-state={row.lane.state.kind}
            >
              <Link href={lanePath(row.lane)} title={row.lane.name}>
                {row.lane.subject}
              </Link>
              <span class="lane-state" title={row.lane.state.text}>
                {KIND_WORDS[row.lane.kind]}
                {row.lane.state.text}
              </span>
            </li>
          ),
        )}
      </ol>
      <div class="lane-tracks" ref={box}>
        <svg
          class="lane-axis"
          width={width}
          height={22}
          role="img"
          aria-label="Time, earlier at the left"
        >
          {ticksOf(window, width).map((tick) => (
            <text key={tick} x={xOf(tick, window, width)} y={15} class="lane-tick">
              {tickLabel(tick)}
            </text>
          ))}
        </svg>
        <svg
          width={width}
          height={height}
          class="lane-field"
          onPointerDown={(event) => {
            drag.current = { x: event.clientX, end: window.to };
          }}
          onPointerMove={(event) => {
            if (!drag.current || event.buttons === 0 || width === 0) return;
            const moved = event.clientX - drag.current.x;
            if (Math.abs(moved) > 3) onPan(drag.current.end - (moved / width) * span);
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
        >
          <title>Sessions over time. Drag to see earlier or later.</title>
          {ticksOf(window, width).map((tick) => (
            <line
              key={tick}
              class="lane-grid"
              x1={xOf(tick, window, width)}
              x2={xOf(tick, window, width)}
              y1={0}
              y2={height}
            />
          ))}
          {rows.map((row, index) =>
            row.kind === "lane" ? (
              <g key={row.lane.key}>
                <line
                  class="lane-rule"
                  x1={0}
                  x2={width}
                  y1={(tops[index] ?? 0) + LANE_H}
                  y2={(tops[index] ?? 0) + LANE_H}
                />
                {lit === row.lane.key && (
                  <rect class="lane-lit" x={0} y={tops[index]} width={width} height={LANE_H} />
                )}
                <LaneBars
                  bars={row.lane.bars}
                  y={tops[index] ?? 0}
                  window={window}
                  width={width}
                  now={now}
                  chosen={chosen?.lane === row.lane.key ? chosen.bar : null}
                  onPick={(bar) => onPick({ lane: row.lane.key, bar })}
                />
              </g>
            ) : null,
          )}
          {links(rows, tops, window, width, now)}
          {nowX >= 0 && nowX <= width && (
            <line class="lane-now" x1={nowX} x2={nowX} y1={0} y2={height} />
          )}
        </svg>
      </div>
    </div>
  );
}
