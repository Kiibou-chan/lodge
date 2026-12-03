import { useEffect } from "preact/hooks";
import type { BackPoint, TimelineEntry } from "../../api/timeline.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { type Mark, stripOf } from "./strip.ts";

// The rows of the strip: the points to go back to on top, then the author's entries, then the
// sessions'.
const BACK_Y = 22;
const YOU_Y = 60;
const SESSION_Y = 96;
const LABEL_Y = 128;
const HEIGHT = 140;

export type Picked = { readonly kind: "entry" | "back"; readonly id: string } | null;
interface Props {
  readonly entries: readonly TimelineEntry[];
  readonly back: readonly BackPoint[];
  readonly picked: Picked;
  readonly onPick: (picked: Picked) => void;
}

const idOf = (mark: Mark) => (mark.kind === "entry" ? mark.entry.id : mark.point.id);
const labelOf = (mark: Mark) =>
  mark.kind === "entry"
    ? `${mark.entry.by === "person" ? "You" : "Session"}: ${mark.entry.text}`
    : `Go back to here, in ${mark.point.chat}: ${mark.point.text}`;

function Shape({ mark }: { readonly mark: Mark }) {
  if (mark.kind === "back")
    return (
      <>
        <line class="strip-flag-pole" x1={mark.x} x2={mark.x} y1={BACK_Y - 9} y2={SESSION_Y} />
        <path class="strip-flag" d={`M ${mark.x} ${BACK_Y - 9} l 10 4 l -10 4 z`} />
      </>
    );
  const y = mark.entry.by === "person" ? YOU_Y : SESSION_Y;
  const many = mark.entry.changes.length > 1;
  return (
    <circle
      cx={mark.x}
      cy={y}
      r={many ? 7 : 5}
      class={`strip-dot strip-${mark.entry.by}${mark.entry.gone ? " strip-gone" : ""}`}
    />
  );
}

// The log along a line of time across the width, which scrolls sideways where it is longer and
// then opens at its end; the rows' names stay at the left while it scrolls.
export function TimelineStrip({ entries, back, picked, onPick }: Props) {
  const { ref: box, width: room } = useWidth<HTMLDivElement>();
  const { marks, labels, width } = stripOf(entries, back, room);
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth;
  }, [box, width]);
  return (
    <div class="strip-frame">
      <div class="strip-bands" aria-hidden="true">
        <span style={{ top: `${YOU_Y - 24}px` }}>You</span>
        <span style={{ top: `${SESSION_Y - 24}px` }}>Sessions</span>
      </div>
      <div class="strip" ref={box}>
        <svg width={width} height={HEIGHT}>
          <title>The log along a line of time</title>
          <line class="strip-axis" x1={0} x2={width} y1={LABEL_Y - 12} y2={LABEL_Y - 12} />
          {labels.map((label) => (
            <text key={`${label.x}`} class="strip-tick" x={label.x} y={LABEL_Y}>
              {label.text}
            </text>
          ))}
          {marks.map((mark) => {
            const on = picked?.kind === mark.kind && picked.id === idOf(mark);
            return (
              // biome-ignore lint/a11y/useSemanticElements: an SVG shape cannot be a button element
              <g
                key={`${mark.kind}-${idOf(mark)}`}
                role="button"
                tabIndex={0}
                aria-label={labelOf(mark)}
                aria-pressed={on}
                class={on ? "strip-pick on" : "strip-pick"}
                onClick={() => onPick(on ? null : { kind: mark.kind, id: idOf(mark) })}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  onPick(on ? null : { kind: mark.kind, id: idOf(mark) });
                }}
              >
                <title>{labelOf(mark)}</title>
                <Shape mark={mark} />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
