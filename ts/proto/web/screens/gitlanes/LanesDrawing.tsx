import { Pressable } from "../../parts/drawing/Pressable.tsx";
import { charsIn, curveThrough, wrapped } from "../../parts/drawing/wrap.ts";
import type { Dot, LanesLaid, Rail } from "./layout.ts";

interface Props {
  readonly laid: LanesLaid;
  // The frame's width, which a lane's name is cut to.
  readonly room: number;
  readonly picked: string | null;
  readonly onPick: (dot: Dot | null) => void;
}

function RailLine({ rail, room }: { rail: Rail; room: number }) {
  return (
    <g class={`lane-rail${rail.kept ? " kept" : ""}`}>
      <line x1={rail.x1} y1={rail.y} x2={rail.x2} y2={rail.y} />
      {rail.label !== null && (
        <text class="lane-label" x={8} y={rail.y - 12}>
          <title>{rail.label}</title>
          {wrapped(rail.label, charsIn(room - 16), 1)[0]}
        </text>
      )}
    </g>
  );
}

// Git as lanes: the main line, a lane for each part's branch with a dot for each step's commit,
// merges as joins into the main line, and kept runs as side lanes.
export function LanesDrawing({ laid, room, picked, onPick }: Props) {
  return (
    <svg
      class="lanes-drawing"
      width={laid.width}
      height={laid.height}
      viewBox={`0 0 ${laid.width} ${laid.height}`}
      aria-label="Branches, commits, and merges"
      onClick={() => onPick(null)}
      onKeyDown={(event) => {
        if (event.key === "Escape") onPick(null);
      }}
    >
      <RailLine rail={laid.main} room={room} />
      {laid.joins.map((join, at) => {
        const across = Math.abs(join.to.x - join.from.x) / 2;
        const points = [
          join.from,
          { x: join.from.x + across, y: join.from.y },
          { x: join.to.x - across, y: join.to.y },
          join.to,
        ];
        return <path key={at} class={`lane-join ${join.kind}`} d={curveThrough(points)} />;
      })}
      {laid.rails.map((rail) => (
        <RailLine key={`${rail.part}:${rail.y}`} rail={rail} room={room} />
      ))}
      {laid.marks.map((mark) => (
        <g key={`${mark.part}:${mark.x}`} class={`lane-mark${mark.stopped ? " stopped" : ""}`}>
          <title>{mark.stopped ? "The merge stopped" : "Merged"}</title>
          <circle cx={mark.x} cy={mark.y} r={mark.stopped ? 6 : 5} />
          {mark.stopped && (
            <path
              d={`M ${mark.x - 3} ${mark.y - 3} L ${mark.x + 3} ${mark.y + 3} M ${mark.x + 3} ${mark.y - 3} L ${mark.x - 3} ${mark.y + 3}`}
            />
          )}
        </g>
      ))}
      {laid.dots.map((dot) => (
        <Pressable
          key={dot.id}
          class={`lane-dot${dot.kept ? " kept" : ""}`}
          state={picked === dot.id ? "picked" : undefined}
          label={`${dot.kept ? "Kept run: " : ""}${dot.name}`}
          onPress={() => onPick(dot)}
        >
          <title>{dot.name}</title>
          <circle class="dot" cx={dot.x} cy={dot.y} r={picked === dot.id ? 7 : 5.5} />
        </Pressable>
      ))}
    </svg>
  );
}
