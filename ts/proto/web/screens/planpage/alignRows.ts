import type { EdgeRoute, Layout, LayoutEdge } from "../../parts/layout/elk.ts";

// The layout with the cards of each row at the top edge of the highest of them, where elkjs puts
// each by its own ties; a line moves with its end at the bottom of one card and the top of the
// other.
export function alignRows(
  made: Layout,
  rows: readonly (readonly string[])[],
  edges: readonly LayoutEdge[],
): Layout {
  const moved = new Map<string, number>();
  for (const row of rows) {
    const top = Math.min(...row.flatMap((id) => made.nodes.get(id)?.y ?? []));
    for (const id of row) moved.set(id, top - (made.nodes.get(id)?.y ?? top));
  }
  const nodes = new Map(
    [...made.nodes].map(([id, node]) => [id, { ...node, y: node.y + (moved.get(id) ?? 0) }]),
  );
  const ends = new Map(edges.map((edge) => [edge.id, edge]));
  return {
    ...made,
    nodes,
    edges: new Map(
      [...made.edges].map(([id, routes]): [string, readonly EdgeRoute[]] => {
        const edge = ends.get(id);
        const first = moved.get(edge?.from ?? "") ?? 0;
        const last = moved.get(edge?.to ?? "") ?? 0;
        return [
          id,
          routes.map((route, at) => ({
            ...route,
            start: at === 0 ? { ...route.start, y: route.start.y + first } : route.start,
            end: at === routes.length - 1 ? { ...route.end, y: route.end.y + last } : route.end,
          })),
        ];
      }),
    ),
  };
}
