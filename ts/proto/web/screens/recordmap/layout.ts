// The records map as a graph for `placeGraph`, and the boxes and curves drawn from its result: the
// areas as regions at the left with a card for each record, the contracts at the right line by
// line, and the curves between them.
import type { MapGroup, MapRecord, RecordMap } from "../../../shared/recordMap.ts";
import { charsIn, wrapped } from "../../parts/drawing/wrap.ts";
import { type GraphEdge, type GraphNode, type Placement, type Point, placeGraph } from "./graph.ts";

// Beyond this many records an area shows as a count until it is opened.
export const FOLD_AT = 40;
const NARROW = 640;
const ROW = 15;
const PAD = 6;
const HEAD = 22;
const AREA_PAD = 8;
const GROUP_GAP = 18;
const FOLDED = 30;
const INDENT = 14;

export interface Box {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly text: readonly string[];
}
export interface RecordBox extends Box {
  readonly record: MapRecord;
}
export interface AreaBox extends Box {
  readonly name: string;
  readonly count: number;
  readonly folded: boolean;
}
// kind "head": a contract's name. "line" or "point": one contract line, or one open point.
export interface ItemBox extends Box {
  readonly kind: "head" | "line" | "point";
}
interface Curve {
  readonly from: string;
  readonly to: string;
  // asks: an open point about the record. replaced: a record and the later one in its place.
  readonly kind: "backs" | "replaced" | "asks";
  readonly points: readonly Point[];
}
export interface Laid {
  readonly width: number;
  readonly height: number;
  readonly areas: readonly AreaBox[];
  readonly records: readonly RecordBox[];
  readonly items: readonly ItemBox[];
  readonly curves: readonly Curve[];
}

const heightOf = (lines: number) => lines * ROW + 2 * PAD;
const LOOSE: MapGroup = {
  of: "",
  name: "Open points of no part",
  sub: false,
  lines: [],
  points: [],
};
const areaId = (name: string) => `area:${name}`;

// The contracts at the right, as nodes in their order, with their text.
function rightNodes(map: RecordMap, side: number) {
  const nodes: GraphNode[] = [];
  const texts = new Map<string, { kind: ItemBox["kind"]; text: readonly string[] }>();
  const all = map.loose.length > 0 ? [...map.groups, { ...LOOSE, points: map.loose }] : map.groups;
  for (const group of all) {
    const w = side - (group.sub ? INDENT : 0);
    const head = wrapped(group.name, charsIn(w), 2);
    const id = `group:${group.of}`;
    texts.set(id, { kind: "head", text: head });
    nodes.push({ id, w, h: head.length * ROW, layer: 1, gap: 4 });
    const items = [
      ...group.lines.map((line) => ({
        id: line.id,
        kind: "line" as const,
        text: `${line.n}. ${line.text}`,
      })),
      ...group.points.map((point) => ({ id: point.id, kind: "point" as const, text: point.text })),
    ];
    items.forEach((item, at) => {
      const text = wrapped(
        item.text,
        charsIn(w - 2 * PAD - (item.kind === "point" ? 12 : 0)),
        item.kind === "line" ? 3 : 2,
      );
      texts.set(item.id, { kind: item.kind, text });
      nodes.push({
        id: item.id,
        w,
        h: heightOf(text.length),
        layer: 1,
        ...(at === items.length - 1 ? { gap: GROUP_GAP } : {}),
      });
    });
  }
  return { nodes, texts };
}

export function layout(map: RecordMap, width: number, open: ReadonlySet<string>): Laid {
  const narrow = width < NARROW;
  const room = width - 26;
  const side = narrow ? Math.floor(room * 0.44) : Math.min(380, Math.floor(room * 0.42));
  const right = rightNodes(map, side);
  const folds = map.areas.reduce((n, area) => n + area.records.length, 0) > FOLD_AT;
  const chars = charsIn(side - 2 * AREA_PAD - 2 * PAD - 12);
  const titles = new Map<string, readonly string[]>();
  // What stands for a record on the map: its card, or its area where that is folded.
  const holder = new Map<string, string>();
  const left: GraphNode[] = map.areas.map((area) => {
    const folded = folds && !open.has(area.name);
    for (const record of area.records)
      holder.set(record.key, folded ? areaId(area.name) : record.key);
    const children = folded
      ? []
      : area.records.map((record): GraphNode => {
          const text = wrapped(record.title, chars, narrow ? 3 : 2);
          titles.set(record.key, text);
          return { id: record.key, w: side - 2 * AREA_PAD, h: heightOf(text.length), layer: 0 };
        });
    return {
      id: areaId(area.name),
      w: side,
      h: FOLDED,
      layer: 0,
      children,
      head: HEAD,
      gap: GROUP_GAP / 2,
    };
  });
  const kinds = new Map<string, Curve["kind"]>();
  const edges: GraphEdge[] = [];
  const edge = (from: string, to: string, kind: Curve["kind"]) => {
    const id = `${from}>${to}`;
    if (from === to || kinds.has(id)) return;
    kinds.set(id, kind);
    edges.push({ id, from, to });
  };
  for (const link of map.links)
    edge(
      holder.get(link.from) ?? link.from,
      link.kind === "backs" ? link.to : (holder.get(link.to) ?? link.to),
      link.kind,
    );
  for (const record of map.areas.flatMap((area) => area.records))
    for (const point of record.points) edge(holder.get(record.key) ?? record.key, point, "asks");
  const placed = placeGraph({ direction: "RIGHT", width, nodes: [...left, ...right.nodes], edges });
  return drawn(map, placed, { edges, kinds, titles, texts: right.texts, folds, open });
}

interface Made {
  readonly edges: readonly GraphEdge[];
  readonly kinds: ReadonlyMap<string, Curve["kind"]>;
  readonly titles: ReadonlyMap<string, readonly string[]>;
  readonly texts: ReadonlyMap<string, { kind: ItemBox["kind"]; text: readonly string[] }>;
  readonly folds: boolean;
  readonly open: ReadonlySet<string>;
}
// The boxes and curves where the placement put them.
function drawn(map: RecordMap, placed: Placement, made: Made): Laid {
  const spot = (id: string) => placed.at.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };
  const areas = map.areas.map((area): AreaBox => {
    const id = areaId(area.name);
    const folded = made.folds && !made.open.has(area.name);
    return {
      id,
      ...spot(id),
      text: [area.name],
      name: area.name,
      count: area.records.length,
      folded,
    };
  });
  const records = map.areas.flatMap((area) =>
    area.records.flatMap((record): RecordBox[] => {
      const text = made.titles.get(record.key);
      return text ? [{ id: record.key, ...spot(record.key), text, record }] : [];
    }),
  );
  const items = [...made.texts].map(
    ([id, { kind, text }]): ItemBox => ({ id, ...spot(id), kind, text }),
  );
  const curves = made.edges.flatMap((edge): Curve[] => {
    const points = placed.edges.get(edge.id);
    return points
      ? [{ from: edge.from, to: edge.to, kind: made.kinds.get(edge.id) ?? "backs", points }]
      : [];
  });
  return { width: placed.width, height: placed.height, areas, records, items, curves };
}
