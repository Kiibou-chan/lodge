import { useMemo, useState } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import { MARKS, type Mark, markCounts } from "../../../shared/buildPlanned.ts";
import type { Plan } from "../../../shared/plans.ts";
import { shapeGraph } from "../../../shared/shapeMap.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { ZoomPan } from "../../parts/drawing/ZoomPan.tsx";
import { useLaidOut } from "../shape/boxes/useLaidOut.ts";
import { fileBox, HEAD, ROW } from "../shape/map/mapBoxes.ts";
import { Beside } from "./Beside.tsx";
import { builtMap, UNPLANNED_BOX } from "./mapMarks.ts";

const MARK_WORDS: Readonly<Record<Mark, string>> = {
  written: "Written",
  changed: "Changed",
  untouched: "Not touched",
  unplanned: "Written but not planned",
};
const OTHER = "Written by another step";

interface Row {
  readonly key: string;
  readonly name: string;
  readonly mark: Mark | null;
  readonly text: string;
}

function Card({
  head,
  rows,
  width,
  picked,
  onPick,
}: {
  readonly head: string;
  readonly rows: readonly Row[];
  readonly width: number;
  readonly picked: string | null;
  readonly onPick: (row: Row) => void;
}) {
  return (
    <foreignObject width={width} height={HEAD + rows.length * ROW}>
      <div class="map-card">
        <div class="map-head" style={{ height: `${HEAD}px` }}>
          <code class="map-path">{head}</code>
        </div>
        {rows.map((row) => (
          <button
            key={row.key}
            type="button"
            class="map-row built-row"
            style={{ height: `${ROW}px` }}
            data-mark={row.mark ?? undefined}
            aria-pressed={picked === row.key}
            title={`${row.name} · ${row.mark ? MARK_WORDS[row.mark] : OTHER}`}
            onClick={() => onPick(row)}
          >
            <span class="built-dot" aria-hidden="true" />
            <code>{row.name}</code>
          </button>
        ))}
      </div>
    </foreignObject>
  );
}

// The count of each mark the map shows, and the picked name with what the build did with it.
function Side({
  counts,
  others,
  pick,
}: {
  readonly counts: Readonly<Record<Mark, number>>;
  readonly others: boolean;
  readonly pick: Row | null;
}) {
  return (
    <div class="built-side">
      <ul class="built-legend">
        {MARKS.filter((mark) => counts[mark] > 0).map((mark) => (
          <li key={mark} class="built-count" data-mark={mark}>
            <span class="built-dot" aria-hidden="true" />
            {MARK_WORDS[mark]} <strong>{counts[mark]}</strong>
          </li>
        ))}
        {others && (
          <li class="built-count meta">
            <span class="built-dot" aria-hidden="true" />
            {OTHER}
          </li>
        )}
      </ul>
      {pick ? (
        <div class="built-picked">
          <p>
            <code>{pick.name}</code>{" "}
            <span class="tag">{pick.mark ? MARK_WORDS[pick.mark] : OTHER}</span>
          </p>
          {pick.text && <p class="meta">{pick.text}</p>}
          <SayAbout
            about={{
              key: `name-${pick.key}`,
              label: "Name",
              text: `${pick.name}${pick.mark ? ` (${MARK_WORDS[pick.mark].toLowerCase()})` : ""}`,
            }}
          />
        </div>
      ) : (
        <p class="meta">Select a name on the map to see it here.</p>
      )}
    </div>
  );
}

interface Props {
  readonly view: BuildView;
  readonly plan: Plan;
  readonly plans: readonly Plan[];
}
// What the build wrote laid over the map of its plan's shape of the code: each name of the step
// written, changed, or not touched, the names of other steps quiet, and the names the builder
// added of its own in a box of their own; beside it a count of each mark and the picked name.
export function BuiltMap({ view, plan, plans }: Props) {
  const graph = useMemo(() => shapeGraph(plan, plans), [plan, plans]);
  const entries = useMemo(
    () =>
      view.stretches.flatMap((each) =>
        each.kind === "plain" ? each.entries : [each.entry, ...each.checks],
      ),
    [view],
  );
  const map = useMemo(
    () => builtMap(graph, plan, view.step.id, entries),
    [graph, plan, view.step.id, entries],
  );
  const { laid, error } = useLaidOut(map.boxes, map.links);
  const [pick, setPick] = useState<Row | null>(null);
  if (graph.files.length === 0)
    return <p class="meta">The plan has no shape of the code to lay the build over.</p>;
  if (error) return <p class="meta">The map was not drawn: {error}</p>;
  const widths = new Map(map.boxes.map((box) => [box.id, box.width]));
  const onPick = (row: Row) => setPick(pick?.key === row.key ? null : row);
  const rowOf = (key: string): Row => {
    const name = graph.names.get(key);
    return { key, name: name?.bare ?? key, mark: map.markOf(key), text: name?.text ?? "" };
  };
  const others = graph.files.some((file) => file.names.some((key) => map.markOf(key) === null));
  const card = (id: string, head: string, rows: readonly Row[]) => {
    const at = laid?.at.get(id);
    return (
      at && (
        <g key={id} transform={`translate(${at.x} ${at.y})`}>
          <Card
            head={head}
            rows={rows}
            width={widths.get(id) ?? 0}
            picked={pick?.key ?? null}
            onPick={onPick}
          />
        </g>
      )
    );
  };
  return (
    <Beside
      need={laid?.width ?? null}
      side={<Side counts={markCounts(map.against)} others={others} pick={pick} />}
    >
      {(room) =>
        laid ? (
          <ZoomPan room={room} width={laid.width} height={laid.height}>
            <svg
              width={laid.width}
              height={laid.height}
              aria-label="What the build wrote, on the map"
            >
              {laid.strokes.map((stroke) => (
                <path key={stroke.id} class="map-line-ink" d={stroke.d} />
              ))}
              {graph.files.map((file) =>
                card(fileBox(file.path), file.path, file.names.map(rowOf)),
              )}
              {card(
                UNPLANNED_BOX,
                "Not in the plan",
                map.against.unplanned.map((name) => ({
                  key: `unplanned:${name.name}`,
                  name: name.name,
                  mark: "unplanned",
                  text: name.files.join(", "),
                })),
              )}
            </svg>
          </ZoomPan>
        ) : (
          <p class="meta">Drawing the map…</p>
        )
      }
    </Beside>
  );
}
