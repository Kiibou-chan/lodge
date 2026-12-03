// Lays out boxes and the lines between them with elkjs's layered algorithm, from plain data: nodes
// with sizes, optional ports and children, and edges between nodes or ports. Every position it
// gives back is from the drawing's top left. elkjs is loaded the first time something is laid out,
// and lays out in a worker, which the server serves at /elk-worker.js.
import type Elk from "./elkApi.js";
import type { ElkEdge, ElkNode, ElkOptions, ElkPoint } from "./elkApi.js";

interface LayoutPort {
  readonly id: string;
  readonly side: "east" | "west" | "north" | "south";
  // Where on its node the port is, from the node's top left.
  readonly x: number;
  readonly y: number;
}
export interface LayoutNode {
  readonly id: string;
  readonly width: number;
  // A node with children is as tall as they are; its own height is then ignored.
  readonly height: number;
  readonly ports?: readonly LayoutPort[];
  // Stacked in the order given, touching, with no room around them.
  readonly children?: readonly LayoutNode[];
  // The column (or row, laid out downwards) the node stands in, counted from 0.
  readonly column?: number;
  // Room kept clear around this node beyond the gaps between nodes.
  readonly margin?: Sides;
}
export interface LayoutEdge {
  readonly id: string;
  // The IDs of a node or a port at each end.
  readonly from: string;
  readonly to: string;
  // The size of a label to place halfway along the edge.
  readonly label?: { readonly width: number; readonly height: number };
}
export interface LayoutInput {
  readonly nodes: readonly LayoutNode[];
  readonly edges: readonly LayoutEdge[];
  readonly direction?: "right" | "down";
  readonly routing?: "splines" | "orthogonal" | "polyline";
  // Room around the drawing, between nodes of a column, and between columns.
  readonly padding?: Sides;
  readonly nodeGap?: number;
  readonly columnGap?: number;
  // Whether parts of the drawing that no edge joins are laid out one beside the other (the
  // default) or in the same columns as the rest.
  readonly apart?: boolean;
  // The order of the top nodes within a column: as given (the default), or the one with the
  // fewest crossings. Children always keep the order given.
  readonly order?: "given" | "crossings";
}
interface Sides {
  readonly top: number;
  readonly left: number;
  readonly bottom: number;
  readonly right: number;
}
const sides = (each: Sides) =>
  `[top=${each.top},left=${each.left},bottom=${each.bottom},right=${each.right}]`;
export interface Point {
  readonly x: number;
  readonly y: number;
}
// One stretch of an edge: for splines, the bends come in threes, each the two control points and
// the end of a cubic curve.
export interface EdgeRoute {
  readonly start: Point;
  readonly bends: readonly Point[];
  readonly end: Point;
}
interface Placed {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly nodes: ReadonlyMap<string, Placed>;
  readonly edges: ReadonlyMap<string, readonly EdgeRoute[]>;
  // Where each edge's label is, by the edge's ID.
  readonly labels: ReadonlyMap<string, Placed>;
}

const WORKER = "/elk-worker.js";
let elk: Promise<Elk> | null = null;
const loaded = () => {
  elk ??= import("./elkApi.js").then(({ default: Made }) => new Made({ workerUrl: WORKER }));
  return elk;
};

const SIDES = { east: "EAST", west: "WEST", north: "NORTH", south: "SOUTH" } as const;

// Children stack in their given order: semi-interactive crossing minimisation keeps the order of
// their positions, and elkjs's model-order options fail on nested graphs.
const STACKED: ElkOptions = {
  "elk.padding": "[top=0,left=0,bottom=0,right=0]",
  "elk.spacing.nodeNode": "0",
  "elk.spacing.edgeNode": "0",
  "elk.spacing.edgeEdge": "0",
  "elk.layered.spacing.nodeNodeBetweenLayers": "0",
  "elk.layered.spacing.edgeNodeBetweenLayers": "0",
  "elk.layered.spacing.edgeEdgeBetweenLayers": "0",
  "elk.layered.crossingMinimization.semiInteractive": "true",
};

// A node for elkjs; `at` is its place in the order given, null where elkjs orders it.
function elkNode(node: LayoutNode, at: number | null, vertical: boolean): ElkNode {
  const options: Record<string, string> = {};
  if (at !== null) options["elk.position"] = vertical ? `(${at},0)` : `(0,${at})`;
  if (node.margin) options["elk.margins"] = sides(node.margin);
  if (node.ports) options["elk.portConstraints"] = "FIXED_POS";
  if (node.column !== undefined) options["elk.partitioning.partition"] = String(node.column);
  const children = node.children ?? [];
  return {
    id: node.id,
    width: node.width,
    ...(children.length > 0 ? {} : { height: node.height }),
    layoutOptions: children.length > 0 ? { ...STACKED, ...options } : options,
    ...(node.ports
      ? {
          ports: node.ports.map((port) => ({
            id: port.id,
            x: port.x,
            y: port.y,
            width: 0,
            height: 0,
            layoutOptions: { "elk.port.side": SIDES[port.side] },
          })),
        }
      : {}),
    ...(children.length > 0
      ? { children: children.map((child, index) => elkNode(child, index, vertical)) }
      : {}),
  };
}

// Every node's place from the drawing's top left, with its parent's.
function placesOf(nodes: readonly ElkNode[], from: Point, into: Map<string, Placed>) {
  for (const node of nodes) {
    const x = from.x + (node.x ?? 0);
    const y = from.y + (node.y ?? 0);
    into.set(node.id, { x, y, width: node.width ?? 0, height: node.height ?? 0 });
    placesOf(node.children ?? [], { x, y }, into);
  }
}

function routesOf(edge: ElkEdge, places: ReadonlyMap<string, Placed>): EdgeRoute[] {
  const by = edge.container ? places.get(edge.container) : undefined;
  const move = (point: ElkPoint): Point => ({
    x: point.x + (by?.x ?? 0),
    y: point.y + (by?.y ?? 0),
  });
  return (edge.sections ?? []).map((section) => ({
    start: move(section.startPoint),
    bends: (section.bendPoints ?? []).map(move),
    end: move(section.endPoint),
  }));
}

function labelOf(edge: ElkEdge, places: ReadonlyMap<string, Placed>): [string, Placed][] {
  const label = edge.labels?.[0];
  if (!label) return [];
  const by = edge.container ? places.get(edge.container) : undefined;
  return [
    [
      edge.id,
      {
        x: (label.x ?? 0) + (by?.x ?? 0),
        y: (label.y ?? 0) + (by?.y ?? 0),
        width: label.width ?? 0,
        height: label.height ?? 0,
      },
    ],
  ];
}

export async function layOut(input: LayoutInput): Promise<Layout> {
  const vertical = input.direction === "down";
  const pad = input.padding ?? { top: 12, left: 12, bottom: 12, right: 12 };
  const given = input.order !== "crossings";
  const graph = await (await loaded()).layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": vertical ? "DOWN" : "RIGHT",
      "elk.edgeRouting": (input.routing ?? "splines").toUpperCase(),
      "elk.hierarchyHandling": input.nodes.some((node) => node.children?.length)
        ? "INCLUDE_CHILDREN"
        : "SEPARATE_CHILDREN",
      "elk.partitioning.activate": String(input.nodes.some((node) => node.column !== undefined)),
      "elk.layered.crossingMinimization.semiInteractive": String(given),
      "elk.separateConnectedComponents": String(input.apart ?? true),
      "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
      "elk.edgeLabels.placement": "CENTER",
      "elk.spacing.nodeNode": String(input.nodeGap ?? 28),
      "elk.layered.spacing.nodeNodeBetweenLayers": String(input.columnGap ?? 72),
      "elk.padding": sides(pad),
    },
    children: input.nodes.map((node, index) => elkNode(node, given ? index : null, vertical)),
    edges: input.edges.map((edge) => ({
      id: edge.id,
      sources: [edge.from],
      targets: [edge.to],
      ...(edge.label ? { labels: [{ id: `${edge.id}|label`, ...edge.label }] } : {}),
    })),
  });
  const nodes = new Map<string, Placed>();
  placesOf(graph.children ?? [], { x: 0, y: 0 }, nodes);
  return {
    width: graph.width ?? 0,
    height: graph.height ?? 0,
    nodes,
    edges: new Map((graph.edges ?? []).map((edge) => [edge.id, routesOf(edge, nodes)])),
    labels: new Map((graph.edges ?? []).flatMap((edge) => labelOf(edge, nodes))),
  };
}
