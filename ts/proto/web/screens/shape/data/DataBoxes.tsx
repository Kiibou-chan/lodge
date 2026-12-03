import { useMemo } from "preact/hooks";
import { dataNames } from "../../../../shared/shapeData.ts";
import { columnsOf, type Name, type ShapeGraph } from "../../../../shared/shapeMap.ts";
import { shapeFindings } from "../../../../shared/shapePaths.ts";
import { bareName } from "../../../../shared/shapeRefs.ts";
import { listed } from "../../../parts/count.ts";
import { useWidth } from "../../../parts/drawing/useWidth.ts";
import { ZoomPan } from "../../../parts/drawing/ZoomPan.tsx";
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

// Each card's column: a structure stands left of what it holds, and one that refers to another by
// its ID does not move it. Cards without a line fill the columns in turn, at least two of them.
function columnsFor(names: readonly Name[], links: readonly Link[], graph: ShapeGraph) {
  const holds = links.flatMap((link) => {
    const line = graph.held[Number(link.id)];
    return line && line.how !== "id" ? [[link.from.box, link.to.box] as const] : [];
  });
  const column = columnsOf(
    names.map((name) => name.key),
    holds,
  );
  const linked = new Set(links.flatMap((link) => [link.from.box, link.to.box]));
  const lone = names.filter((name) => !linked.has(name.key));
  const wide = Math.max(
    2,
    Math.ceil(Math.sqrt(lone.length)),
    ...[...linked].map((key) => (column.get(key) ?? 0) + 1),
  );
  lone.forEach((name, at) => {
    column.set(name.key, at % wide);
  });
  return column;
}

// The data structures of the shape as cards, with a curved line from each field that holds or
// names another structure to that structure's head.
export function DataBoxes() {
  const { graph, plan, pick, setPick, checked } = useShape();
  const names = useMemo(() => structures(graph), [graph]);
  const { boxes, links } = useMemo(() => {
    const shown = new Set(names.map((name) => name.key));
    const links: (Link & { readonly id: string })[] = graph.held.flatMap((line, at) => {
      const from = graph.names.get(line.from);
      const row = from?.fields.findIndex((field) => field.name === line.field) ?? -1;
      return shown.has(line.from) && shown.has(line.to) && line.from !== line.to && row >= 0
        ? [{ id: String(at), from: { box: line.from, row }, to: { box: line.to, row: null } }]
        : [];
    });
    const column = columnsFor(names, links, graph);
    const boxes: Box[] = names.map((name) => ({
      id: name.key,
      width: CARD_WIDTH,
      head: headOf(name),
      rows: name.fields.map(() => FIELD),
      column: column.get(name.key) ?? 0,
    }));
    return { boxes, links };
  }, [graph, names]);
  const { ref, width } = useWidth<HTMLDivElement>();
  const { laid, error } = useLaidOut(boxes, links, width);
  if (error) return <p class="meta">The data structures were not drawn: {error}</p>;
  if (!laid)
    return (
      <div class="shape-map" ref={ref}>
        <p class="meta">Drawing the data structures…</p>
      </div>
    );
  const dot = `data-dot-${plan.of}`;
  const drawn = links.map((link) => graph.held[Number(link.id)]?.how);
  const ids = drawn.includes("id");
  const holds = drawn.some((how) => how !== undefined && how !== "id");
  // Said by the plan check where the page shows its findings.
  const unused = checked ? [] : shapeFindings(plan, graph).data;
  const byId = new Map(links.map((link) => [link.id, graph.held[Number(link.id)]]));
  return (
    <div class="shape-map" ref={ref}>
      <ZoomPan room={width} width={laid.width} height={laid.height}>
        <svg width={laid.width} height={laid.height} aria-label="Data structures">
          <defs>
            <marker id={dot} viewBox="0 0 6 6" refX="3" refY="3" markerWidth="6" markerHeight="6">
              <circle cx="3" cy="3" r="2.5" class="data-dot" />
            </marker>
          </defs>
          {laid.strokes.map((stroke) => {
            const held = stroke.links.flatMap((id) => byId.get(id) ?? []);
            const line = held[0];
            if (!line) return null;
            const picked = held.some((each) =>
              pick?.kind === "name"
                ? pick.key === each.from || pick.key === each.to
                : pick?.from === each.from && pick.to === each.to,
            );
            const words = line.how === "id" ? "refers to" : "holds";
            const end = (at: "start" | "end") =>
              stroke.head === at || stroke.tail === at ? `url(#${dot})` : undefined;
            return (
              // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
              <g
                key={stroke.id}
                class="map-line"
                data-picked={picked || undefined}
                data-id={held.every((each) => each.how === "id") || undefined}
                role="button"
                tabIndex={0}
                aria-label={`${graph.names.get(line.from)?.bare ?? line.from} ${words} ${graph.names.get(line.to)?.bare ?? line.to}`}
                {...press(() =>
                  setPick(
                    held.length > 1
                      ? { kind: "name", key: line.to }
                      : { kind: "line", from: line.from, to: line.to, words },
                  ),
                )}
              >
                <path class="map-line-hit" d={stroke.d} />
                <path
                  class="map-line-ink"
                  d={stroke.d}
                  marker-start={end("start")}
                  marker-end={end("end")}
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
      </ZoomPan>
      {(holds || ids) && (
        <p class="meta shape-legend">
          {holds && (
            <>
              <svg width="28" height="8" aria-hidden="true">
                <path class="legend-holds" d="M 0 4 H 28" />
              </svg>{" "}
              Holds it{" "}
            </>
          )}
          {ids && (
            <>
              <svg width="28" height="8" aria-hidden="true">
                <path class="legend-id" d="M 0 4 H 28" />
              </svg>{" "}
              Refers to it by its ID
            </>
          )}
        </p>
      )}
      {unused.length > 0 && (
        <p class="meta">
          No name takes, returns, or holds {listed(unused.map((name) => bareName(name.name)))}.
        </p>
      )}
    </div>
  );
}
