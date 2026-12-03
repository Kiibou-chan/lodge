import { useMemo } from "preact/hooks";
import { dataNames } from "../../../../shared/shapeData.ts";
import type { Name, ShapeGraph } from "../../../../shared/shapeMap.ts";
import { shapeFindings } from "../../../../shared/shapePaths.ts";
import { bareName } from "../../../../shared/shapeRefs.ts";
import { listed } from "../../../parts/count.ts";
import type { Box, Link } from "../boxes/layout.ts";
import { useLaidOut } from "../boxes/useLaidOut.ts";
import { useShape } from "../context.ts";
import { press } from "../press.ts";
import { CARD_HEAD, CARD_WIDTH, DataCard, FIELD, STORED } from "./DataCard.tsx";

const headOf = (name: Name) => CARD_HEAD + (name.stored ? STORED : 0);

// The structures to draw, with every one that a field of another holds.
function structures(graph: ShapeGraph): readonly Name[] {
  const data = dataNames(graph);
  const keys = new Set(data.map((name) => name.key));
  const held = graph.held.flatMap((line) =>
    keys.has(line.to) ? [] : (graph.names.get(line.to) ?? []),
  );
  return [...data, ...new Map(held.map((name) => [name.key, name])).values()];
}

// The data structures of the shape as cards, with a curved line from each field that holds or
// names another structure to that structure's head.
export function DataBoxes() {
  const { graph, plan, pick, setPick } = useShape();
  const names = useMemo(() => structures(graph), [graph]);
  const { boxes, links } = useMemo(() => {
    const shown = new Set(names.map((name) => name.key));
    const boxes: Box[] = names.map((name) => ({
      id: name.key,
      width: CARD_WIDTH,
      head: headOf(name),
      rows: name.fields.map(() => FIELD),
    }));
    const links: (Link & { readonly id: string })[] = graph.held.flatMap((line, at) => {
      const from = graph.names.get(line.from);
      const row = from?.fields.findIndex((field) => field.name === line.field) ?? -1;
      return shown.has(line.from) && shown.has(line.to) && line.from !== line.to && row >= 0
        ? [{ id: String(at), from: { box: line.from, row }, to: { box: line.to, row: null } }]
        : [];
    });
    return { boxes, links };
  }, [graph, names]);
  const { laid, error } = useLaidOut(boxes, links);
  if (error) return <p class="meta">The data structures were not drawn: {error}</p>;
  if (!laid) return <p class="meta">Drawing the data structures…</p>;
  const dot = `data-dot-${plan.of}`;
  const ids = graph.held.some((line) => line.how === "id");
  const unused = shapeFindings(plan, graph).data;
  return (
    <div class="shape-map">
      <div class="shape-map-scroll">
        <svg width={laid.width} height={laid.height} aria-label="Data structures">
          <defs>
            <marker id={dot} viewBox="0 0 6 6" refX="3" refY="3" markerWidth="6" markerHeight="6">
              <circle cx="3" cy="3" r="2.5" class="data-dot" />
            </marker>
          </defs>
          {links.map((link) => {
            const line = graph.held[Number(link.id)];
            const d = laid.paths.get(link.id);
            if (!line || !d) return null;
            const picked =
              pick?.kind === "name"
                ? pick.key === line.from || pick.key === line.to
                : pick?.from === line.from && pick.to === line.to;
            const words = line.how === "id" ? "refers to" : "holds";
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
              <g
                key={link.id}
                class="map-line"
                data-picked={picked || undefined}
                data-id={line.how === "id" || undefined}
                role="button"
                tabIndex={0}
                aria-label={`${graph.names.get(line.from)?.bare ?? line.from} ${words} ${graph.names.get(line.to)?.bare ?? line.to}`}
                {...press(() => setPick({ kind: "line", from: line.from, to: line.to, words }))}
              >
                <path class="map-line-hit" d={d} />
                <path
                  class="map-line-ink"
                  d={d}
                  marker-start={`url(#${dot})`}
                  marker-end={`url(#${dot})`}
                />
              </g>
            );
          })}
          {names.map((name, at) => {
            const place = laid.at.get(name.key);
            const box = boxes[at];
            if (!place || !box) return null;
            const height = box.head + box.rows.reduce((sum, row) => sum + row, 0);
            return (
              <g key={name.key} transform={`translate(${place.x} ${place.y})`}>
                <DataCard name={name} height={height} />
              </g>
            );
          })}
        </svg>
      </div>
      <p class="meta shape-legend">
        <svg width="28" height="8" aria-hidden="true">
          <path class="legend-holds" d="M 0 4 H 28" />
        </svg>{" "}
        Holds it
        {ids && (
          <>
            {" "}
            <svg width="28" height="8" aria-hidden="true">
              <path class="legend-id" d="M 0 4 H 28" />
            </svg>{" "}
            Refers to it by its ID
          </>
        )}
      </p>
      {unused.length > 0 && (
        <p class="meta">
          No name takes, returns, or holds {listed(unused.map((name) => bareName(name.name)))}.
        </p>
      )}
    </div>
  );
}
