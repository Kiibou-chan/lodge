// The records map as input for the shared layout: the areas stacked in a column, each a parent
// node with a node for its head and one for each of its records, and the contracts stacked in a
// column to its right line by line, or under it where the room is too narrow for two columns. The
// curves from a record to each contract line it backs are drawn once the columns stand, so the
// layout is given none.
import type { MapGroup, MapRecord, RecordMap } from "../../../shared/recordMap.ts";
import { charsIn, wrapped } from "../../parts/drawing/wrap.ts";
import type { LayoutInput, LayoutNode } from "../../parts/layout/elk.ts";

// Beyond this many records an area shows as a count until it is opened.
export const FOLD_AT = 40;
export const ROW = 15;
export const PAD = 6;
const HEAD = 22;
// Room kept at each side of the cards inside an area, and above and below each card.
export const AREA_PAD = 8;
export const CARD_GAP = 3;
// Room under each area, inside its node, before the next.
export const AREA_GAP = 10;
// How far a curve between two records bows out to the left of their areas.
export const BOW = 26;
const GROUP_GAP = 18;
const FOLDED = 34;
const INDENT = 14;
const COLUMN_GAP = 64;
// The narrowest and widest a column's cards are; between them the two columns share the room.
const NARROWEST = 250;
const WIDEST = 720;
// Below this card width a record's title takes three lines.
const TIGHT = 300;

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
  // Every curve, and where on its node's height each end meets it.
  readonly links: readonly Link[];
  readonly anchors: ReadonlyMap<string, number>;
  readonly folds: boolean;
  readonly stacked: boolean;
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
export const cardHeight = (lines: number) => lines * ROW + 2 * PAD;

// The contracts as nodes in their order, each a group of its name and its lines, with the text
// each shows.
function contracts(map: RecordMap, side: number, anchors: Map<string, number>) {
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
      anchors.set(item.id, own / 2);
      return { id: item.id, width, height: own + (at === items.length - 1 ? GROUP_GAP : 0) };
    });
    const top = { id: `${id}|head`, width, height: head.length * ROW + 4 };
    nodes.push({ id, width, height: 0, children: [top, ...children] });
  }
  const column: LayoutNode = {
    id: "column:contracts",
    width: side,
    height: 0,
    children: nodes,
  };
  return { column, texts, owner };
}

// The areas as nodes; a folded area is one node.
function areas(
  map: RecordMap,
  side: number,
  open: ReadonlySet<string> | "all",
  anchors: Map<string, number>,
) {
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
      anchors.set(id, FOLDED / 2);
      return { id, width, height: FOLDED + AREA_GAP };
    }
    const cards = area.records.map((record: MapRecord): LayoutNode => {
      holder.set(record.key, record.key);
      const text = wrapped(record.title, chars, side < TIGHT ? 3 : 2);
      titles.set(record.key, text);
      const height = cardHeight(text.length) + 2 * CARD_GAP;
      anchors.set(record.key, height / 2);
      return { id: record.key, width, height };
    });
    return {
      id,
      width,
      height: 0,
      children: [
        { id: headId(id), width, height: HEAD },
        ...cards,
        { id: `${id}|gap`, width, height: AREA_GAP },
      ],
    };
  });
  const column: LayoutNode = { id: "column:areas", width, height: 0, children: nodes };
  return { column, titles, holder, areaOf };
}

const PADDING = { top: 12, left: AREA_PAD + BOW, bottom: 12, right: 12 };
const STACKED_PADDING = { ...PADDING, right: AREA_PAD + BOW };
const STACK_GAP = 24;

// The width of each column's cards in a room this wide, in steps of 20 so that a small change of
// the window keeps the layout: an even share of it, or the whole of it where two columns of the
// narrowest cards do not fit and the contracts stand under the areas.
export interface Columns {
  readonly side: number;
  readonly stacked: boolean;
}
const steps = (width: number) => Math.floor(width / 20) * 20;
export function columnsFor(room: number): Columns {
  const share = (room - COLUMN_GAP - PADDING.left - PADDING.right - 2 * AREA_PAD) / 2;
  if (share >= NARROWEST) return { side: Math.min(WIDEST, steps(share)), stacked: false };
  const whole = room - STACKED_PADDING.left - STACKED_PADDING.right - 2 * AREA_PAD;
  return { side: Math.max(200, steps(whole)), stacked: true };
}

// The areas stand in one column at the left, one under the other, and the contracts in one at the
// right or under them; `open` holds the areas shown in full where there are too many records to
// show every one.
export function graphOf(
  map: RecordMap,
  open: ReadonlySet<string>,
  { side, stacked }: Columns,
): Graph {
  const folds = map.areas.reduce((n, area) => n + area.records.length, 0) > FOLD_AT;
  const anchors = new Map<string, number>();
  const right = contracts(map, side, anchors);
  const left = areas(map, side + 2 * AREA_PAD, folds ? open : "all", anchors);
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
  return {
    input: {
      nodes: stacked
        ? [
            {
              id: "column:both",
              width: side,
              height: 0,
              children: [
                left.column,
                { id: "column:gap", width: side, height: STACK_GAP },
                right.column,
              ],
            },
          ]
        : [
            { ...left.column, column: 0 },
            { ...right.column, column: 1 },
          ],
      edges: [],
      apart: false,
      direction: "right",
      padding: stacked ? STACKED_PADDING : PADDING,
      nodeGap: 6,
      columnGap: COLUMN_GAP,
    },
    titles: left.titles,
    items: right.texts,
    links,
    anchors,
    folds,
    stacked,
  };
}
