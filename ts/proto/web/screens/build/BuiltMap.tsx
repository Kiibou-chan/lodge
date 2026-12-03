import { useMemo, useState } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import { MARKS, type Mark, markCounts } from "../../../shared/buildPlanned.ts";
import type { Plan } from "../../../shared/plans.ts";
import { shapeGraph } from "../../../shared/shapeMap.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { useLaidOut } from "../shape/boxes/useLaidOut.ts";
import { fileBox, HEAD, ROW } from "../shape/map/mapBoxes.ts";
import { FitSvg } from "./FitSvg.tsx";
import { builtMap, UNPLANNED_BOX } from "./mapMarks.ts";

const MARK_WORDS: Readonly<Record<Mark, string>> = {
  written: "Written",
  changed: "Changed",
  untouched: "Not touched",
  unplanned: "Written but not planned",
};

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
            title={`${row.name}${row.mark ? ` · ${MARK_WORDS[row.mark]}` : " · Another step's"}`}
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

interface Props {
  readonly view: BuildView;
  readonly plan: Plan;
  readonly plans: readonly Plan[];
}
// What the build wrote laid over the map of its plan's shape of the code: each name of the step
// written, changed, or not touched, the names of other steps quiet, and the names the builder
// added of its own in a box of their own; a count of each mark under it.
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
  const counts = markCounts(map.against);
  if (graph.files.length === 0)
    return <p class="meta">The plan has no shape of the code to lay the build over.</p>;
  if (error) return <p class="meta">The map was not drawn: {error}</p>;
  const widths = new Map(map.boxes.map((box) => [box.id, box.width]));
  const onPick = (row: Row) => setPick(pick?.key === row.key ? null : row);
  const rowOf = (key: string): Row => {
    const name = graph.names.get(key);
    return { key, name: name?.bare ?? key, mark: map.markOf(key), text: name?.text ?? "" };
  };
  return (
    <div class="built-map">
      <p class="built-legend">
        {MARKS.map((mark) => (
          <span key={mark} class="built-count" data-mark={mark}>
            <span class="built-dot" aria-hidden="true" />
            {MARK_WORDS[mark]} <strong>{counts[mark]}</strong>
          </span>
        ))}
        <span class="built-count meta">
          <span class="built-dot" aria-hidden="true" />
          Another step's
        </span>
      </p>
      {laid ? (
        <FitSvg width={laid.width} height={laid.height} label="What the build wrote, on the map">
          {map.links.map((link) => {
            const d = laid.paths.get(link.id);
            return d && <path key={link.id} class="map-line-ink" d={d} />;
          })}
          {graph.files.map((file) => {
            const at = laid.at.get(fileBox(file.path));
            return (
              at && (
                <g key={file.path} transform={`translate(${at.x} ${at.y})`}>
                  <Card
                    head={file.path}
                    rows={file.names.map(rowOf)}
                    width={widths.get(fileBox(file.path)) ?? 0}
                    picked={pick?.key ?? null}
                    onPick={onPick}
                  />
                </g>
              )
            );
          })}
          {(() => {
            const at = laid.at.get(UNPLANNED_BOX);
            return (
              at && (
                <g transform={`translate(${at.x} ${at.y})`}>
                  <Card
                    head="Not in the plan"
                    rows={map.against.unplanned.map((name) => ({
                      key: `unplanned:${name.name}`,
                      name: name.name,
                      mark: "unplanned",
                      text: name.files.join(", "),
                    }))}
                    width={widths.get(UNPLANNED_BOX) ?? 0}
                    picked={pick?.key ?? null}
                    onPick={onPick}
                  />
                </g>
              )
            );
          })()}
        </FitSvg>
      ) : (
        <p class="meta">Drawing the map…</p>
      )}
      {pick && (
        <div class="built-picked">
          <code>{pick.name}</code>
          <span class="tag">{pick.mark ? MARK_WORDS[pick.mark] : "Another step's"}</span>
          {pick.text && <span class="meta">{pick.text}</span>}
          <SayAbout
            about={{
              key: `name-${pick.key}`,
              label: "Name",
              text: `${pick.name}${pick.mark ? ` (${MARK_WORDS[pick.mark].toLowerCase()})` : ""}`,
            }}
          />
        </div>
      )}
    </div>
  );
}
