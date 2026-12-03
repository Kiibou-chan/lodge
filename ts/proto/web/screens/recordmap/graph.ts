// The one place the records map is laid out: plain nodes with sizes and edges in, positions and
// each edge's points out. This is a hand layout in two layers, left to right; a layout engine with
// the same input and output can take its place.

export interface GraphNode {
  readonly id: string;
  readonly w: number;
  readonly h: number;
  // 0: the left layer, 1: the right one.
  readonly layer: 0 | 1;
  // Nodes inside this one, stacked under `head`; its height then follows from them.
  readonly children?: readonly GraphNode[];
  readonly head?: number;
  // Space kept below the node.
  readonly gap?: number;
}
export interface GraphEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}
export interface Graph {
  readonly direction: "RIGHT";
  readonly width: number;
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
}
export interface Point {
  readonly x: number;
  readonly y: number;
}
interface Spot extends Point {
  readonly w: number;
  readonly h: number;
}
export interface Placement {
  readonly width: number;
  readonly height: number;
  readonly at: ReadonlyMap<string, Spot>;
  // Each edge's points from its start to its end: two for an edge across the layers, four for one
  // within a layer, which bows out to the left.
  readonly edges: ReadonlyMap<string, readonly Point[]>;
}

// Room at the left for edges within the left layer.
const INSET = 26;
const GAP = 6;
const PAD = 8;

// The middle height of each node of the right layer, by ID; that layer keeps its order.
function placeRight(graph: Graph, at: Map<string, Spot>) {
  let y = 0;
  for (const node of graph.nodes.filter((each) => each.layer === 1)) {
    at.set(node.id, { x: graph.width - node.w, y, w: node.w, h: node.h });
    y += node.h + (node.gap ?? GAP);
  }
  return y;
}

// The left layer in the order that makes the edges cross least: each node, and each node inside
// one, by the average height its edges end at; nodes without edges go last.
function placeLeft(graph: Graph, at: Map<string, Spot>) {
  const ends = new Map<string, number[]>();
  for (const edge of graph.edges) {
    const to = at.get(edge.to);
    if (to) ends.set(edge.from, [...(ends.get(edge.from) ?? []), to.y + to.h / 2]);
  }
  const weight = (node: GraphNode): number => {
    const own = [...(ends.get(node.id) ?? []), ...(node.children ?? []).map(weight)].filter(
      Number.isFinite,
    );
    return own.length === 0
      ? Number.POSITIVE_INFINITY
      : own.reduce((a, b) => a + b, 0) / own.length;
  };
  const ordered = (nodes: readonly GraphNode[]) =>
    nodes
      .map((node, place) => ({ node, weight: weight(node), place }))
      .sort((a, b) => a.weight - b.weight || a.place - b.place)
      .map(({ node }) => node);
  let y = 0;
  for (const node of ordered(graph.nodes.filter((each) => each.layer === 0))) {
    const top = y;
    const children = node.children ?? [];
    if (children.length === 0) y += node.h;
    else {
      y += node.head ?? 0;
      for (const child of ordered(children)) {
        at.set(child.id, { x: INSET + PAD, y, w: child.w, h: child.h });
        y += child.h + GAP;
      }
      y += PAD - GAP;
    }
    at.set(node.id, { x: INSET, y: top, w: node.w, h: y - top });
    y += node.gap ?? GAP;
  }
  return y;
}

export function placeGraph(graph: Graph): Placement {
  const at = new Map<string, Spot>();
  const right = placeRight(graph, at);
  const left = placeLeft(graph, at);
  const edges = new Map<string, readonly Point[]>();
  for (const edge of graph.edges) {
    const a = at.get(edge.from);
    const b = at.get(edge.to);
    if (!a || !b) continue;
    const ay = a.y + a.h / 2;
    const by = b.y + b.h / 2;
    edges.set(
      edge.id,
      a.x === b.x || Math.abs(a.x - b.x) < INSET
        ? [
            { x: a.x, y: ay },
            { x: a.x - INSET + 4, y: ay },
            { x: b.x - INSET + 4, y: by },
            { x: b.x, y: by },
          ]
        : [
            { x: a.x + a.w, y: ay },
            { x: b.x, y: by },
          ],
    );
  }
  return { width: graph.width, height: Math.max(left, right), at, edges };
}
