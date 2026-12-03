import { useMemo, useState } from "preact/hooks";
import { useLaidOut } from "../boxes/useLaidOut.ts";
import { inStep, useShape } from "../context.ts";
import { press } from "../press.ts";
import { MapEdge, MapFile } from "./MapBox.tsx";
import { edgeBox, edgeNames, fileBox, folds, hidden, type MapLink, mapBoxes } from "./mapBoxes.ts";

// The shape as a map: files as cards in columns, each left of what it uses, with a curved line
// from each name to what it uses and the names of other plans and outside the code at the edge.
export function ShapeMap() {
  const { graph, pick, setPick, step } = useShape();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const picked = pick?.kind === "name" ? pick.key : null;
  const { boxes, links } = useMemo(() => mapBoxes(graph, open), [graph, open]);
  const { laid, error } = useLaidOut(boxes, links);
  const folded = folds(graph);
  if (error) return <p class="meta">The map was not drawn: {error}</p>;
  if (!laid) return <p class="meta">Drawing the map…</p>;
  const widths = new Map(boxes.map((box) => [box.id, box.width]));
  const toggle = (path: string) => {
    const next = new Set(open);
    if (!next.delete(path)) next.add(path);
    setOpen(next);
  };
  const lineState = (link: MapLink) => ({
    picked:
      link.lines.some((line) => line.from === picked || line.to === picked) ||
      (pick?.kind === "line" &&
        link.lines.some((line) => line.from === pick.from && line.to === pick.to)),
    step:
      step !== "all" &&
      link.lines.some((line) => inStep(step, graph.names.get(line.from)?.step ?? null)),
    back: link.lines.some((line) => line.back),
  });
  const backs = graph.lines.some((line) => line.back);
  const bare = (key: string) => graph.names.get(key)?.bare ?? key;
  return (
    <div class="shape-map">
      {folded && (
        <p class="meta">Each file is folded to one box. Select a file's path to open it.</p>
      )}
      <div class="shape-map-scroll">
        <svg width={laid.width} height={laid.height} aria-label="Map of the shape">
          {links.map((link) => {
            const d = laid.paths.get(link.id);
            if (!d || link.lines.every((line) => hidden(graph, line, picked))) return null;
            const state = lineState(link);
            const first = link.lines[0];
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
              <g
                key={link.id}
                class="map-line"
                data-picked={state.picked || undefined}
                data-step={state.step || undefined}
                data-back={state.back || undefined}
                role="button"
                tabIndex={0}
                aria-label={first && `${bare(first.from)} ${first.how} ${bare(first.to)}`}
                {...press(
                  () =>
                    first &&
                    setPick({ kind: "line", from: first.from, to: first.to, words: first.how }),
                )}
              >
                <path class="map-line-hit" d={d} />
                <path class="map-line-ink" d={d} />
                {link.lines.length > 1 && <title>{`${link.lines.length} lines`}</title>}
              </g>
            );
          })}
          {graph.files.map((file) => {
            const at = laid.at.get(fileBox(file.path));
            return (
              at && (
                <g key={file.path} transform={`translate(${at.x} ${at.y})`}>
                  <MapFile
                    file={file}
                    width={widths.get(fileBox(file.path)) ?? 0}
                    folded={folded && !open.has(file.path)}
                    onToggle={folded ? () => toggle(file.path) : null}
                  />
                </g>
              )
            );
          })}
          {edgeNames(graph).map((key) => {
            const at = laid.at.get(edgeBox(key));
            return (
              at && (
                <g key={key} transform={`translate(${at.x} ${at.y})`}>
                  <MapEdge name={key} width={widths.get(edgeBox(key)) ?? 0} />
                </g>
              )
            );
          })}
        </svg>
      </div>
      {backs && (
        <p class="meta shape-legend">
          <svg width="28" height="8" aria-hidden="true">
            <path class="legend-back" d="M 0 4 H 28" />
          </svg>{" "}
          A dashed line runs against the order of the files, from right to left.
        </p>
      )}
    </div>
  );
}
