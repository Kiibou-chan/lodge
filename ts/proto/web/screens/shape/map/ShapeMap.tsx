import { useMemo, useState } from "preact/hooks";
import { type FolderLine, folderMap } from "../../../../shared/shapeFolders.ts";
import { ArrowHead } from "../../../parts/drawing/ArrowHead.tsx";
import { useWidth } from "../../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../../parts/drawing/ZoomPan.tsx";
import { inStep, useShape } from "../context.ts";
import { FolderCardView } from "./FolderCardView.tsx";
import { FolderStroke } from "./FolderStroke.tsx";
import { folderLayout } from "./folderLayout.ts";
import { MapEdge } from "./MapBox.tsx";
import { MapLegend } from "./MapLegend.tsx";

// The shape as a map of its folders: a card for each folder, from the folders nothing uses at the
// top to the ones that use nothing at the bottom, and a line between two folders where a name of
// one uses a name of the other. Selecting a folder opens it in place, with its files and the lines
// between them; selecting it again closes it. Names of other plans and outside the code stand at the
// edge, joined to what uses them.
export function ShapeMap() {
  const { graph, plan, pick, step, lit } = useShape();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const picked = pick?.kind === "name" ? pick.key : null;
  const { ref, width } = useWidth<HTMLDivElement>();
  const map = useMemo(() => folderMap(graph, open), [graph, open]);
  const laid = useMemo(
    () =>
      folderLayout(
        map,
        (key) => {
          const name = graph.names.get(key);
          if (name?.side === "own") return name.bare.length + 10;
          return Math.max(name?.bare.length ?? 0, `From ${name?.planName ?? ""}, not built`.length);
        },
        width,
      ),
    [map, graph, width],
  );
  const toggle = (id: string) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    setOpen(next);
  };
  const stateOf = ({ lines }: FolderLine) => ({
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
  const strokes = (inner: boolean) =>
    laid.strokes
      .filter((stroke) => stroke.inner === inner)
      .map((stroke) => (
        <FolderStroke key={stroke.id} stroke={stroke} arrow={arrow} {...stateOf(stroke.line)} />
      ));
  return (
    <div class="shape-map" ref={ref}>
      <ZoomPan room={width} width={laid.width} height={laid.height}>
        <svg width={laid.width} height={laid.height} aria-label="Map of the shape's folders">
          <defs>
            <ArrowHead id={arrow} />
          </defs>
          {strokes(false)}
          {laid.cards.map((placed) => (
            <g key={placed.card.id} transform={`translate(${placed.rect.x} ${placed.rect.y})`}>
              <FolderCardView placed={placed} onToggle={() => toggle(placed.card.id)} />
            </g>
          ))}
          {[...laid.edges].map(([key, rect]) => (
            <g key={key} transform={`translate(${rect.x} ${rect.y})`}>
              <MapEdge name={key} width={rect.width} />
            </g>
          ))}
          {strokes(true)}
        </svg>
      </ZoomPan>
      <MapLegend arrow={arrow} />
    </div>
  );
}
