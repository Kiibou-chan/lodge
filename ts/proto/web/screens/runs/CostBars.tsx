import type { ComponentChildren } from "preact";
import type { BarRow } from "./costRows.ts";
import { type Measure, sumWords } from "./words.ts";

const WIDTH = 1000;
const HEIGHT = 14;

interface Props {
  readonly rows: readonly BarRow[];
  readonly measure: Measure;
  // The largest whole of the section, so that bars of one section compare.
  readonly most: number;
  // What stands under a row's number, such as a link.
  readonly more?: (row: BarRow) => ComponentChildren;
}
// Stacked bars, one a row: the name, a bar split by kind of run, and the numbers beside it.
export function CostBars({ rows, measure, most, more }: Props) {
  return (
    <ul class="cost-bars">
      {rows.map((row) => {
        let x = 0;
        return (
          <li key={row.key} class="cost-row">
            <div class="cost-name">
              <span>{row.label}</span>
              {row.note && <span class="cost-note">{row.note}</span>}
            </div>
            <svg
              class="cost-bar"
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={sumWords(row.total)}
            >
              {row.segments.map(({ kind, sum }) => {
                const width = most > 0 ? ((sum[measure] ?? 0) / most) * WIDTH : 0;
                const at = x;
                x += width;
                return (
                  <rect
                    key={kind}
                    class={`cost-${kind}`}
                    x={at}
                    y={0}
                    width={width}
                    height={HEIGHT}
                  >
                    <title>{sumWords(sum)}</title>
                  </rect>
                );
              })}
            </svg>
            <div class="cost-sum">
              <span>{sumWords(row.total)}</span>
              {more?.(row)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// The largest whole among rows, in a measure.
export const mostOf = (rows: readonly BarRow[], measure: Measure) =>
  Math.max(0, ...rows.map((row) => row.total[measure] ?? 0));
