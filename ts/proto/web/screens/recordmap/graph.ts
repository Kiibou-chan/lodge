// The records map as input for the shared layout: each area a parent node with a node for its head
// and one for each of its records, the contracts in a column to its right line by line, and an edge
// from a record to each contract line it backs.
import type { MapGroup, MapRecord, RecordMap } from "../../../shared/recordMap.ts";
import { charsIn, wrapped } from "../../parts/drawing/wrap.ts";
import type { LayoutEdge, LayoutInput, LayoutNode } from "../../parts/layout/elk.ts";

// Beyond this many records an area shows as a count until it is opened.
export const FOLD_AT = 40;
export const ROW = 15;
export const PAD = 6;
const HEAD = 22;
// Room kept at each side of the cards inside an area, and above and below each card.
export const AREA_PAD = 8;
export const CARD_GAP = 3;
// How far a curve between two records bows out to the left of their areas.
export const BOW = 26;
const GROUP_GAP = 18;
const FOLDED = 30;
const INDENT = 14;

export type ItemKind = "head" | "line" | "point";
export type CurveKind = "backs" | "replaced" | "asks";
interface Link {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: CurveKind;
}
export interface Graph {
  readonly input: LayoutInput;
  // The wrapped text of each record card, and of each contract name, line, and open point.
  readonly titles: ReadonlyMap<string, readonly string[]>;
  readonly items: ReadonlyMap<
    string,
    { readonly kind: ItemKind; readonly text: readonly string[] }
  >;
  // Every curve, the ones within the left column too, which the layout is not given.
  readonly links: readonly Link[];
  readonly folds: boolean;
}

const LOOSE: MapGroup = {
  of: "",
  name: "Open points of no part",
  sub: false,
  lines: [],
  points: [],
};
export const areaId = (name: string) => `area:${name}`;
const headId = (area: string) => `${area}|head`;
const portId = (id: string, side: "east" | "west") => `${id}|${side}`;
export const cardHeight = (lines: number) => lines * ROW + 2 * PAD;

function portAt(id: string, width: number, height: number, side: "east" | "west") {
  return [{ id: portId(id, side), side, x: side === "east" ? width : 0, y: height / 2 }];
}

// The contracts as nodes in their order, each a group of its name and its lines, with the text
// each shows.
function contracts(map: RecordMap, side: number) {
  const nodes: LayoutNode[] = [];
  const texts = new Map<string, { kind: ItemKind; text: readonly string[] }>();
  const owner = new Map<string, string>();
  const all = map.loose.length > 0 ? [...map.groups, { ...LOOSE, points: map.loose }] : map.groups;
  for (const group of all) {
    const width = side - (group.sub ? INDENT : 0);
    const head = wrapped(group.name, charsIn(width), 2);
    const id = `group:${group.of}`;
    texts.set(id, { kind: "head", text: head });
    const items = [
      ...group.lines.map((line) => ({
        id: line.id,
        kind: "line" as const,
        text: `${line.n}. ${line.text}`,
      })),
      ...group.points.map((point) => ({ id: point.id, kind: "point" as const, text: point.text })),
    ];
    const children = items.map((item, at): LayoutNode => {
      const text = wrapped(
        item.text,
        charsIn(width - 2 * PAD - (item.kind === "point" ? 12 : 0)),
        item.kind === "line" ? 3 : 2,
      );
      texts.set(item.id, { kind: item.kind, text });
      owner.set(item.id, id);
      const own = cardHeight(text.length);
      return {
        id: item.id,
        width,
        height: own + (at === items.length - 1 ? GROUP_GAP : 0),
        ports: portAt(item.id, width, own, "west"),
      };
    });
    const top = { id: `${id}|head`, width, height: head.length * ROW + 4 };
    nodes.push({ id, width, height: 0, column: 1, children: [top, ...children] });
  }
  return { nodes, texts, owner };
}

// The areas as nodes; a folded area is one node.
function areas(map: RecordMap, side: number, open: ReadonlySet<string> | "all", narrow: boolean) {
  const width = side - 2 * AREA_PAD;
  const chars = charsIn(width - 2 * PAD - 12);
  const titles = new Map<string, readonly string[]>();
  const holder = new Map<string, string>();
  const areaOf = new Map<string, string>();
  const nodes = map.areas.map((area): LayoutNode => {
    const id = areaId(area.name);
    for (const record of area.records) areaOf.set(record.key, id);
    if (open !== "all" && !open.has(area.name)) {
      for (const record of area.records) holder.set(record.key, id);
      return { id, width, height: FOLDED, column: 0, ports: portAt(id, width, FOLDED, "east") };
    }
    const cards = area.records.map((record: MapRecord): LayoutNode => {
      holder.set(record.key, record.key);
      const text = wrapped(record.title, chars, narrow ? 3 : 2);
      titles.set(record.key, text);
      const height = cardHeight(text.length) + 2 * CARD_GAP;
      return { id: record.key, width, height, ports: portAt(record.key, width, height, "east") };
    });
    return {
      id,
      width,
      height: 0,
      column: 0,
      children: [{ id: headId(id), width, height: HEAD }, ...cards],
    };
  });
  return { nodes, titles, holder, areaOf };
}

// elkjs lays out the parts of a graph that nothing joins one beside the other, and the wrapper has
// no option against it. A node of no size at each column, joined to one node of each part, keeps
// the drawing in two columns.
function joined(
  left: readonly LayoutNode[],
  right: readonly LayoutNode[],
  links: readonly Link[],
  top: (id: string) => string,
) {
  const parent = new Map<string, string>();
  const root = (id: string): string => {
    const up = parent.get(id) ?? id;
    return up === id ? id : root(up);
  };
  for (const node of [...left, ...right]) parent.set(node.id, node.id);
  for (const link of links) parent.set(root(top(link.from)), root(top(link.to)));
  const ends = { id: "anchor:left", width: 0, height: 0, column: 0 };
  const far = { id: "anchor:right", width: 0, height: 0, column: 1 };
  const reps = new Map<string, LayoutNode>();
  for (const node of [...left, ...right])
    if (!reps.has(root(node.id))) reps.set(root(node.id), node);
  if (reps.size <= 1) return { nodes: [], edges: [] };
  const leftIds = new Set(left.map((node) => node.id));
  const edges: LayoutEdge[] = [{ id: "anchor", from: ends.id, to: far.id }];
  for (const [part, node] of reps) {
    const there = [...parent.keys()].find((id) => root(id) === part && leftIds.has(id));
    edges.push(
      there
        ? { id: `anchor:${part}`, from: there, to: far.id }
        : { id: `anchor:${part}`, from: ends.id, to: node.id },
    );
  }
  return { nodes: [ends, far], edges };
}

// `open` holds the areas shown in full where there are too many records to show every one.
export function graphOf(map: RecordMap, open: ReadonlySet<string>, narrow: boolean): Graph {
  const side = narrow ? 250 : 340;
  const folds = map.areas.reduce((n, area) => n + area.records.length, 0) > FOLD_AT;
  const right = contracts(map, side);
  const left = areas(map, side, folds ? open : "all", narrow);
  const links: Link[] = [];
  const seen = new Set<string>();
  const link = (from: string, to: string, kind: CurveKind) => {
    const id = `${from}>${to}`;
    if (from === to || seen.has(id)) return;
    seen.add(id);
    links.push({ id, from, to, kind });
  };
  for (const each of map.links)
    link(
      left.holder.get(each.from) ?? each.from,
      each.kind === "backs" ? each.to : (left.holder.get(each.to) ?? each.to),
      each.kind,
    );
  for (const record of map.areas.flatMap((area) => area.records))
    for (const point of record.points)
      link(left.holder.get(record.key) ?? record.key, point, "asks");
  const edges: LayoutEdge[] = links
    .filter((each) => each.kind !== "replaced")
    .map((each) => ({
      id: each.id,
      from: portId(each.from, "east"),
      to: portId(each.to, "west"),
    }));
  const anchors = joined(
    left.nodes,
    right.nodes,
    links.filter((each) => each.kind !== "replaced"),
    (id) => left.areaOf.get(id) ?? right.owner.get(id) ?? id,
  );
  return {
    input: {
      nodes: [...left.nodes, ...right.nodes, ...anchors.nodes],
      edges: [...edges, ...anchors.edges],
      direction: "right",
      padding: { top: 12, left: AREA_PAD + BOW, bottom: 12, right: 12 },
      nodeGap: 6,
      columnGap: 140,
    },
    titles: left.titles,
    items: right.texts,
    links,
    folds,
  };
}
