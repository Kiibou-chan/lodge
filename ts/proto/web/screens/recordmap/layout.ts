// Where each thing of the records map is drawn: the areas as regions at the left with a card for
// each record, the contracts at the right line by line, and the curves between them. Records in an
// area are ordered by where their contract lines stand, so that the curves cross little.
import type { MapGroup, MapRecord, RecordMap } from "../../../shared/recordMap.ts";
import { charsIn, wrapped } from "../../parts/drawing/wrap.ts";

// Beyond this many records an area shows as a count until it is opened.
export const FOLD_AT = 40;
export const NARROW = 640;
const BOW = 26;
const ROW = 15;
const PAD = 6;
const GAP = 6;
const HEAD = 22;
const AREA_PAD = 8;
const GROUP_GAP = 18;
const FOLDED = 30;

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
export interface GroupBox extends Box {
  readonly group: MapGroup;
}
// kind "line" or "point": one contract line, or one open point of the group above it.
export interface ItemBox extends Box {
  readonly kind: "line" | "point";
  readonly group: string;
  readonly n: number;
}
export interface Curve {
  readonly from: string;
  readonly to: string;
  // asks: an open point about the record.
  readonly kind: "backs" | "replaced" | "asks";
  readonly path: { x1: number; y1: number; x2: number; y2: number };
}
export interface Laid {
  readonly width: number;
  readonly height: number;
  readonly bow: number;
  readonly areas: readonly AreaBox[];
  readonly records: readonly RecordBox[];
  readonly groups: readonly GroupBox[];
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

// The contracts at the right, top to bottom.
function laidRight(map: RecordMap, x: number, w: number) {
  const groups: GroupBox[] = [];
  const items: ItemBox[] = [];
  const chars = charsIn(w - 2 * PAD);
  let y = 0;
  const all = map.loose.length > 0 ? [...map.groups, { ...LOOSE, points: map.loose }] : map.groups;
  for (const group of all) {
    const indent = group.sub ? 14 : 0;
    const text = wrapped(group.name, charsIn(w - indent), 2);
    groups.push({
      id: `group:${group.of}`,
      x: x + indent,
      y,
      w: w - indent,
      h: text.length * ROW,
      text,
      group,
    });
    y += text.length * ROW + 4;
    const lines = group.lines.map((line) => ({
      id: line.id,
      kind: "line" as const,
      n: line.n,
      text: `${line.n}. ${line.text}`,
    }));
    const points = group.points.map((point) => ({
      id: point.id,
      kind: "point" as const,
      n: 0,
      text: point.text,
    }));
    for (const item of [...lines, ...points]) {
      const text = wrapped(
        item.text,
        chars - Math.ceil(indent / 6.6),
        item.kind === "line" ? 3 : 2,
      );
      const h = heightOf(text.length);
      items.push({ ...item, group: group.of, x: x + indent, y, w: w - indent, h, text });
      y += h + GAP;
    }
    y += GROUP_GAP;
  }
  return { groups, items, height: y };
}

// The middle height of each contract line and point, by ID.
const middles = (items: readonly ItemBox[]) =>
  new Map(items.map((item) => [item.id, item.y + item.h / 2]));
// Where a record's curves end at the right, on average; records with none go last.
function weightOf(record: MapRecord, map: RecordMap, at: ReadonlyMap<string, number>) {
  const ends = map.links
    .filter((link) => link.kind === "backs" && link.from === record.key)
    .flatMap((link) => at.get(link.to) ?? []);
  const points = record.points.flatMap((point) => at.get(point) ?? []);
  const all = [...ends, ...points];
  return all.length === 0 ? Number.POSITIVE_INFINITY : all.reduce((a, b) => a + b, 0) / all.length;
}
const byWeight = <T>(items: readonly T[], weight: (item: T) => number) =>
  items
    .map((item, at) => ({ item, weight: weight(item), at }))
    .sort((a, b) => a.weight - b.weight || a.at - b.at)
    .map(({ item }) => item);

export function layout(map: RecordMap, width: number, open: ReadonlySet<string>): Laid {
  const narrow = width < NARROW;
  const room = width - BOW;
  const side = narrow ? Math.floor(room * 0.44) : Math.min(340, Math.floor(room * 0.4));
  const rightX = width - side;
  const right = laidRight(map, rightX, side);
  const at = middles(right.items);
  const total = map.areas.reduce((n, area) => n + area.records.length, 0);
  const folds = total > FOLD_AT;
  const weightOfArea = (records: readonly MapRecord[]) => {
    const all = records.map((record) => weightOf(record, map, at)).filter(Number.isFinite);
    return all.length === 0
      ? Number.POSITIVE_INFINITY
      : all.reduce((a, b) => a + b, 0) / all.length;
  };
  const areas: AreaBox[] = [];
  const records: RecordBox[] = [];
  const holder = new Map<string, string>();
  const chars = charsIn(side - 2 * AREA_PAD - 2 * PAD - 12);
  let y = 0;
  for (const area of byWeight(map.areas, (each) => weightOfArea(each.records))) {
    const folded = folds && !open.has(area.name);
    const top = y;
    y += folded ? FOLDED : HEAD;
    if (!folded)
      for (const record of byWeight(area.records, (each) => weightOf(each, map, at))) {
        const text = wrapped(record.title, chars, narrow ? 3 : 2);
        const h = heightOf(text.length);
        records.push({
          id: record.key,
          x: BOW + AREA_PAD,
          y,
          w: side - 2 * AREA_PAD,
          h,
          text,
          record,
        });
        holder.set(record.key, record.key);
        y += h + GAP;
      }
    else for (const record of area.records) holder.set(record.key, `area:${area.name}`);
    const h = y - top + (folded ? 0 : AREA_PAD - GAP);
    const text = [area.name];
    areas.push({
      id: `area:${area.name}`,
      x: BOW,
      y: top,
      w: side,
      h,
      text,
      name: area.name,
      count: area.records.length,
      folded,
    });
    y = top + h + GROUP_GAP / 2;
  }
  const boxes = new Map<string, Box>(
    [...records, ...areas, ...right.items].map((box) => [box.id, box]),
  );
  const curves: Curve[] = [];
  const seen = new Set<string>();
  const curve = (from: string, to: string, kind: Curve["kind"]) => {
    const a = boxes.get(from);
    const b = boxes.get(to);
    const key = `${from}>${to}`;
    if (!a || !b || a === b || seen.has(key)) return;
    seen.add(key);
    const folded = a.id.startsWith("area:");
    const path =
      kind !== "replaced"
        ? { x1: a.x + a.w, y1: a.y + (folded ? FOLDED / 2 : a.h / 2), x2: b.x, y2: b.y + b.h / 2 }
        : { x1: a.x, y1: a.y + a.h / 2, x2: b.x, y2: b.y + b.h / 2 };
    curves.push({ from, to, kind, path });
  };
  for (const link of map.links)
    curve(
      holder.get(link.from) ?? link.from,
      link.kind === "backs" ? link.to : (holder.get(link.to) ?? link.to),
      link.kind,
    );
  for (const record of map.areas.flatMap((area) => area.records))
    for (const point of record.points) curve(holder.get(record.key) ?? record.key, point, "asks");
  const height = Math.max(y, right.height);
  return {
    width,
    height,
    bow: BOW,
    areas,
    records,
    groups: right.groups,
    items: right.items,
    curves,
  };
}
