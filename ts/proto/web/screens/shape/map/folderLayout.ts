// The folder map's places and strokes, from the cards and lines of `folderMap`: cards stand in rows
// from top to bottom, a row of cards wraps where the room is narrow, and a line leaves a card or a
// file at the side that faces what it joins.
import type { FolderCard, FolderLine, FolderMap } from "../../../../shared/shapeFolders.ts";

export const HEAD = 42;
export const FILE_HEAD = 26;
export const ROW = 22;
const PAD = 12;
const GAP = 28;
const BETWEEN = 64;
const FILE_GAP = 22;
const INSET = 12;
// Room kept at the right of an open folder's files for the lines between them.
const MARGIN = 32;
const CHAR = 7.2;
const MOST_WIDTH = 320;
const LEAST_WIDTH = 240;

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface PlacedCard {
  readonly card: FolderCard;
  readonly rect: Rect;
  // Each file of an open folder, from the card's top left.
  readonly files: ReadonlyMap<string, Rect>;
}
export interface Stroke {
  readonly id: string;
  readonly line: FolderLine;
  readonly d: string;
  readonly label: { readonly x: number; readonly y: number };
  readonly width: number;
  // Whether it runs between files of one open folder, drawn over that folder's card.
  readonly inner: boolean;
}
export interface FolderLaid {
  readonly width: number;
  readonly height: number;
  readonly cards: readonly PlacedCard[];
  readonly edges: ReadonlyMap<string, Rect>;
  readonly strokes: readonly Stroke[];
}

// The height of a file of an open folder, or of a file card, with its head and a row for each name.
export const fileHeight = (names: number) => FILE_HEAD + names * ROW;

export function cardHeight(card: FolderCard) {
  const aside = card.aside ? ROW : 0;
  if (card.kind === "file") return fileHeight(card.names) + aside;
  if (!card.open) return HEAD + card.files.length * ROW + aside;
  const files = card.files.reduce((sum, file) => sum + fileHeight(file.names.length), 0);
  return HEAD + INSET + files + Math.max(0, card.files.length - 1) * FILE_GAP + INSET;
}

// One width for every card: at least 240, wide enough for the longest name up to 320, and for the
// longest path whatever that takes, so that no path is cut.
function widthOf(map: FolderMap, nameLength: (key: string) => number) {
  const files = map.cards.flatMap((card) => card.files);
  const paths = [
    ...map.cards.map((card) => card.path.length * CHAR + 48),
    ...files.map((file) => file.path.length * CHAR + 48 + MARGIN + INSET),
  ];
  const names = [...files.flatMap((file) => file.names), ...map.edge].map(
    (key) => nameLength(key) * CHAR + 80 + MARGIN + INSET,
  );
  return Math.round(Math.max(LEAST_WIDTH, Math.min(MOST_WIDTH, Math.max(0, ...names)), ...paths));
}

function filesOf(card: FolderCard, width: number): Map<string, Rect> {
  const files = new Map<string, Rect>();
  if (!card.open) return files;
  let y = HEAD + INSET;
  for (const file of card.files) {
    const height = fileHeight(file.names.length);
    files.set(`file:${file.path}`, { x: INSET, y, width: width - INSET - MARGIN, height });
    y += height + FILE_GAP;
  }
  return files;
}

const strokeWidth = (count: number) => Math.min(7, 1.2 + 1.2 * Math.log2(count));

// Where on a rect a line meets it: along the top or bottom edge, or at the middle of a side.
type Side = "top" | "bottom" | "left" | "right";

export function folderLayout(
  map: FolderMap,
  nameLength: (key: string) => number,
  room: number,
): FolderLaid {
  const width = widthOf(map, nameLength);
  const perRow = Math.max(1, Math.floor((room - 2 * PAD + GAP) / (width + GAP)));
  const levels = [...new Set(map.cards.filter((card) => !card.aside).map((card) => card.row))].sort(
    (one, two) => one - two,
  );
  const groups: (readonly (FolderCard | string)[])[] = [
    ...levels.map((level) => map.cards.filter((card) => card.row === level)),
    map.edge,
    map.cards.filter((card) => card.aside),
  ];
  const placed: PlacedCard[] = [];
  const edges = new Map<string, Rect>();
  let y = PAD;
  let right = 0;
  for (const group of groups)
    for (let from = 0; from < group.length; from += perRow) {
      const line = group.slice(from, from + perRow);
      const heights = line.map((each) => (typeof each === "string" ? HEAD : cardHeight(each)));
      line.forEach((each, at) => {
        const rect = { x: PAD + at * (width + GAP), y, width, height: heights[at] ?? 0 };
        right = Math.max(right, rect.x + width);
        if (typeof each === "string") edges.set(each, rect);
        else placed.push({ card: each, rect, files: filesOf(each, width) });
      });
      y += Math.max(0, ...heights) + BETWEEN;
    }
  const total = { width: right + PAD, height: Math.max(PAD * 2, y - BETWEEN + PAD) };
  const rects = new Map<string, Rect>(edges);
  for (const each of placed) {
    rects.set(each.card.id, each.rect);
    for (const [id, file] of each.files)
      rects.set(id, {
        x: each.rect.x + file.x,
        y: each.rect.y + file.y,
        width: file.width,
        height: file.height,
      });
  }
  return { ...total, cards: placed, edges, strokes: strokesOf(map.lines, rects, placed) };
}

function sideOf(from: Rect, to: Rect): [Side, Side] {
  if (to.y >= from.y + from.height) return ["bottom", "top"];
  if (to.y + to.height <= from.y) return ["top", "bottom"];
  return to.x >= from.x + from.width ? ["right", "left"] : ["left", "right"];
}

// The points the lines meet an edge at are spread along it in the order the lines are given.
function strokesOf(
  lines: readonly FolderLine[],
  rects: ReadonlyMap<string, Rect>,
  cards: readonly PlacedCard[],
): Stroke[] {
  const inside = (id: string) => cards.find((each) => each.files.has(id))?.card.id ?? null;
  const ends = lines.flatMap((line) => {
    const from = rects.get(line.from);
    const to = rects.get(line.to);
    return from && to ? [{ line, from, to, sides: sideOf(from, to) }] : [];
  });
  const total = new Map<string, number>();
  const spot = (id: string, side: Side) => `${id}|${side}`;
  for (const each of ends)
    for (const [id, side] of [
      [each.line.from, each.sides[0]],
      [each.line.to, each.sides[1]],
    ] as const)
      total.set(spot(id, side), (total.get(spot(id, side)) ?? 0) + 1);
  const used = new Map<string, number>();
  const point = (rect: Rect, id: string, side: Side) => {
    const at = used.get(spot(id, side)) ?? 0;
    used.set(spot(id, side), at + 1);
    const share = (at + 1) / ((total.get(spot(id, side)) ?? 1) + 1);
    if (side === "top") return { x: rect.x + rect.width * share, y: rect.y };
    if (side === "bottom") return { x: rect.x + rect.width * share, y: rect.y + rect.height };
    return {
      x: side === "left" ? rect.x : rect.x + rect.width,
      y: rect.y + rect.height * share,
    };
  };
  return ends.map(({ line, from, to, sides }, index) => {
    const folder = inside(line.from);
    const one = folder !== null && folder === inside(line.to);
    const a = point(from, line.from, sides[0]);
    const b = point(to, line.to, sides[1]);
    const stroke = { id: `${line.from}>${line.to}`, line, width: strokeWidth(line.count) };
    if (one) {
      const out = Math.min(22, 10 + 4 * index);
      const x = Math.max(from.x + from.width, to.x + to.width);
      return {
        ...stroke,
        inner: true,
        d: `M ${x} ${from.y + from.height / 2} C ${x + out * 1.3} ${from.y + from.height / 2} ${x + out * 1.3} ${to.y + to.height / 2} ${x} ${to.y + to.height / 2}`,
        label: { x: x + out, y: (from.y + from.height / 2 + to.y + to.height / 2) / 2 },
      };
    }
    const vertical = sides[0] === "top" || sides[0] === "bottom";
    const lead = Math.max(24, (vertical ? Math.abs(b.y - a.y) : Math.abs(b.x - a.x)) / 2);
    const away = (side: Side) =>
      ({
        top: { x: 0, y: -lead },
        bottom: { x: 0, y: lead },
        left: { x: -lead, y: 0 },
        right: { x: lead, y: 0 },
      })[side];
    const ax = away(sides[0]);
    const bx = away(sides[1]);
    return {
      ...stroke,
      inner: false,
      d: `M ${a.x} ${a.y} C ${a.x + ax.x} ${a.y + ax.y} ${b.x + bx.x} ${b.y + bx.y} ${b.x} ${b.y}`,
      label: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  });
}
