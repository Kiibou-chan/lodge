import { useMemo, useState } from "preact/hooks";
import type { Line } from "../../../../shared/shapeMap.ts";
import { ArrowHead } from "../../../parts/drawing/ArrowHead.tsx";
import { useWidth } from "../../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../../parts/drawing/ZoomPan.tsx";
import { useLaidOut } from "../boxes/useLaidOut.ts";
import { inStep, useShape } from "../context.ts";
import { MapEdge, MapFile } from "./MapBox.tsx";
import { MapLegend } from "./MapLegend.tsx";
import { MapStroke } from "./MapStroke.tsx";
import { edgeBox, edgeNames, fileBox, folds, hidden, mapBoxes } from "./mapBoxes.ts";

// The shape as a map: files as cards in columns, each left of what it uses, with a curved line
// from each name to what it uses and the names of other plans and outside the code at the edge.
// Where the columns are wider than the room, they stand in bands one under another, and a line
// between bands runs beside the files it joins.
export function ShapeMap() {
  const { graph, plan, pick, step, lit } = useShape();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const picked = pick?.kind === "name" ? pick.key : null;
  const { boxes, links } = useMemo(() => mapBoxes(graph, open), [graph, open]);
  const { ref, width } = useWidth<HTMLDivElement>();
  const { laid, error } = useLaidOut(boxes, links, width);
  const folded = folds(graph);
  if (error) return <p class="meta">The map was not drawn: {error}</p>;
  const widths = new Map(boxes.map((box) => [box.id, box.width]));
  const byId = new Map(links.map((link) => [link.id, link]));
  const toggle = (path: string) => {
    const next = new Set(open);
    if (!next.delete(path)) next.add(path);
    setOpen(next);
  };
  const stateOf = (lines: readonly Line[]) => ({
    picked:
      lines.some(
        (line) => line.from === picked || line.to === picked || lit?.lines.has(line.key),
      ) ||
      (pick?.kind === "line" &&
        lines.some((line) => line.from === pick.from && line.to === pick.to)),
    step:
      step !== "all" &&
      lines.some((line) => inStep(step, graph.names.get(line.from)?.step ?? null)),
  });
  const arrow = `map-arrow-${plan.of}`;
  return (
    <div class="shape-map" ref={ref}>
      {folded && (
        <p class="meta">Each file is folded to one box. Select a file's path to open it.</p>
      )}
      {!laid ? (
        <p class="meta">Drawing the map…</p>
      ) : (
        <ZoomPan room={width} width={laid.width} height={laid.height}>
          <svg width={laid.width} height={laid.height} aria-label="Map of the shape">
            <defs>
              <ArrowHead id={arrow} />
            </defs>
            {laid.strokes.map((stroke) => {
              const lines = stroke.links.flatMap((id) => byId.get(id)?.lines ?? []);
              if (lines.length === 0 || lines.every((line) => hidden(graph, line, picked)))
                return null;
              return (
                <MapStroke
                  key={stroke.id}
                  stroke={stroke}
                  lines={lines}
                  arrow={arrow}
                  {...stateOf(lines)}
                />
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
        </ZoomPan>
      )}
      <MapLegend arrow={arrow} backs={graph.lines.some((line) => line.back)} />
    </div>
  );
}
