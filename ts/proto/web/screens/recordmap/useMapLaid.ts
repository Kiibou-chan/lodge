import { useEffect, useMemo, useState } from "preact/hooks";
import type { RecordMap } from "../../../shared/recordMap.ts";
import { type Layout, layOut } from "../../parts/layout/elk.ts";
import { type Columns, type Graph, graphOf } from "./graph.ts";
import { drawn, type Laid } from "./layout.ts";

// The records map laid out, null while the layout is worked out. It is worked out again only when
// the map, the areas opened, or the columns change; a late layout of an earlier graph is dropped.
export function useMapLaid(map: RecordMap | null, open: ReadonlySet<string>, columns: Columns) {
  const { side, stacked } = columns;
  const graph = useMemo(
    () => (map ? graphOf(map, open, { side, stacked }) : null),
    [map, open, side, stacked],
  );
  const [done, setDone] = useState<{ graph: Graph; layout: Layout } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!graph) return;
    let current = true;
    layOut(graph.input).then(
      (layout) => {
        if (current) setDone({ graph, layout });
      },
      (caught: unknown) => {
        if (current) setError(caught instanceof Error ? caught.message : String(caught));
      },
    );
    return () => {
      current = false;
    };
  }, [graph]);
  const laid = useMemo<Laid | null>(
    () => (map && done && done.graph === graph ? drawn(map, done.graph, done.layout, open) : null),
    [map, graph, done, open],
  );
  return { laid, error };
}
