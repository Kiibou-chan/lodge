// The folder map's places, from the cards and lines of `folderMap`: cards stand in rows from top to
// bottom, a row of cards wraps where the room is narrow, and names wrap inside a card, whose height
// follows the wrapped rows. Every place is counted from the top left of the card that holds it,
// border included, which is also where the page draws it from.
import type { FolderCard, FolderMap } from "../../../../shared/shapeFolders.ts";
import { type Band, type Frame, MARGIN, type Rect, type Stroke, strokesOf } from "./folderRoute.ts";

export type { Point, Rect, Stroke } from "./folderRoute.ts";

export const HEAD = 42;
export const FILE_HEAD = 26;
export const ROW = 22;
// The height of a row where hover is not available and on a narrow screen.
export const TOUCH_ROW = 40;
export const BORDER = 1;
const LINE = 16;
const ROW_PAD = 6;
const SIDES = 16;
const PAD = 12;
const GAP = 28;
const BETWEEN = 64;
const FILE_GAP = 22;
const INSET = 12;
const CHAR = 7.2;
const MOST_WIDTH = 320;
const LEAST_WIDTH = 240;

export interface PlacedCard {
  readonly card: FolderCard;
  readonly rect: Rect;
  // Each file of an open folder, from the card's top left.
  readonly files: ReadonlyMap<string, Rect>;
  // The height of the row of each name, and, in a closed folder, of each file by its path.
  readonly rows: ReadonlyMap<string, number>;
}
export interface FolderLaid {
  readonly width: number;
  readonly height: number;
  readonly cards: readonly PlacedCard[];
  readonly edges: ReadonlyMap<string, Rect>;
  readonly strokes: readonly Stroke[];
}

const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);

// How many lines text of this many characters takes in this much room, breaking anywhere.
const linesIn = (chars: number, room: number) =>
  Math.max(1, Math.ceil(chars / Math.max(1, Math.floor((room - SIDES) / CHAR))));
const rowHeight = (lines: number, least: number) => Math.max(least, lines * LINE + ROW_PAD);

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

function rowsOf(card: FolderCard, width: number, nameLength: (key: string) => number, row: number) {
  const rows = new Map<string, number>();
  const closed = card.kind === "folder" && !card.open;
  const room = card.open ? width - INSET - MARGIN : width - 2 * BORDER;
  for (const file of card.files) {
    if (closed) rows.set(file.path, rowHeight(linesIn(baseName(file.path).length, room), row));
    else
      for (const key of file.names) rows.set(key, rowHeight(linesIn(nameLength(key), room), row));
  }
  return rows;
}

const sum = (heights: Iterable<number>) => [...heights].reduce((total, each) => total + each, 0);
const fileHeight = (card: FolderCard["files"][number], rows: ReadonlyMap<string, number>) =>
  FILE_HEAD + sum(card.names.map((key) => rows.get(key) ?? 0));

function cardHeight(card: FolderCard, rows: ReadonlyMap<string, number>, row: number) {
  const aside = card.aside ? row : 0;
  const frame = 2 * BORDER;
  if (card.kind === "file") return frame + FILE_HEAD + sum(rows.values()) + aside;
  if (!card.open) return frame + HEAD + sum(rows.values()) + aside;
  const files = sum(card.files.map((file) => fileHeight(file, rows)));
  const gaps = Math.max(0, card.files.length - 1) * FILE_GAP;
  return frame + HEAD + INSET + files + gaps + INSET + aside;
}

function filesOf(card: FolderCard, width: number, rows: ReadonlyMap<string, number>) {
  const files = new Map<string, Rect>();
  if (!card.open) return files;
  let y = BORDER + HEAD + INSET;
  for (const file of card.files) {
    const height = fileHeight(file, rows);
    files.set(`file:${file.path}`, { x: INSET, y, width: width - INSET - MARGIN, height });
    y += height + FILE_GAP;
  }
  return files;
}

// A name at the edge: its row and the line saying where it is from.
const edgeHeight = (chars: number, width: number, row: number) => {
  const lines = linesIn(chars, width - 2 * BORDER);
  return 2 * BORDER + rowHeight(lines, row) + lines * LINE + 4;
};

export function folderLayout(
  map: FolderMap,
  nameLength: (key: string) => number,
  room: number,
  row = ROW,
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
  const bands: Band[] = [];
  const bandOf = new Map<string, number>();
  let y = PAD;
  let right = 0;
  for (const group of groups)
    for (let from = 0; from < group.length; from += perRow) {
      const line = group.slice(from, from + perRow).map((each) => {
        if (typeof each === "string")
          return {
            each,
            rows: new Map<string, number>(),
            height: edgeHeight(nameLength(each), width, row),
          };
        const rows = rowsOf(each, width, nameLength, row);
        return { each, rows, height: cardHeight(each, rows, row) };
      });
      const tallest = Math.max(0, ...line.map((one) => one.height));
      line.forEach(({ each, rows, height }, at) => {
        const rect = { x: PAD + at * (width + GAP), y, width, height };
        right = Math.max(right, rect.x + width);
        bandOf.set(typeof each === "string" ? each : each.id, bands.length);
        if (typeof each === "string") edges.set(each, rect);
        else placed.push({ card: each, rect, files: filesOf(each, width, rows), rows });
      });
      bands.push({ top: y, bottom: y + tallest });
      y += tallest + BETWEEN;
    }
  const rects = new Map<string, Rect>(edges);
  const holder = new Map<string, string>();
  for (const each of placed) {
    rects.set(each.card.id, each.rect);
    for (const [id, file] of each.files) {
      holder.set(id, each.card.id);
      rects.set(id, {
        x: each.rect.x + file.x,
        y: each.rect.y + file.y,
        width: file.width,
        height: file.height,
      });
    }
  }
  const frame: Frame = { rects, holder, bands, bandOf, right, space: PAD };
  const strokes = strokesOf(map.lines, frame);
  const reach = Math.max(
    right,
    ...strokes.flatMap((stroke) => stroke.points.map((point) => point.x)),
  );
  return {
    width: reach + PAD,
    height: Math.max(PAD * 2, y - BETWEEN + PAD),
    cards: placed,
    edges,
    strokes,
  };
}
