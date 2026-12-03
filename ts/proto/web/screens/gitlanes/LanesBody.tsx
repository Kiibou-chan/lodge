import type { GitLanes } from "../../../shared/gitLanes.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { LanesDrawing } from "./LanesDrawing.tsx";
import { type Dot, lanesLaid } from "./layout.ts";

interface Props {
  readonly lanes: GitLanes;
  readonly picked: string | null;
  readonly onPick: (dot: Dot | null) => void;
}

// The lanes with each row's name at its left, clear of every line, and the drawing taking the
// rest of the width; where it is wider than that, the drawing scrolls and the names stay.
export function LanesBody({ lanes, picked, onPick }: Props) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const laid = lanesLaid(lanes, width);
  const names = new Map(lanes.lanes.map((lane) => [lane.part, lane]));
  return (
    <div class="lanes-body">
      <ol class="lanes-names">
        {laid.rows.map((row) => {
          const lane = names.get(row.part);
          return (
            <li key={row.part} class="lanes-row" style={{ height: `${row.height}px` }}>
              <span class="lanes-name" title={lane?.name}>
                {lane?.name ?? "Main line"}
              </span>
            </li>
          );
        })}
      </ol>
      <div ref={ref} class="lanes-track">
        <LanesDrawing laid={laid} picked={picked} onPick={onPick} />
      </div>
    </div>
  );
}
