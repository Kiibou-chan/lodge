// The strokes of the folder map. A line between two cards leaves the lower or upper edge of the
// card, runs along the gap between two rows of cards, and, where it passes rows between, down a
// gutter right of every card; it never runs through a card it does not join. A line to a file of an
// open folder runs through the margin right of that folder's files to the card's edge first.
import type { FolderLine } from "../../../../shared/shapeFolders.ts";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Point {
  readonly x: number;
  readonly y: number;
}
export interface Stroke {
  readonly id: string;
  readonly line: FolderLine;
  // From the start of the line to its arrow head.
  readonly points: readonly Point[];
  readonly d: string;
  readonly label: Point;
  readonly width: number;
  // Whether it runs between files of one open folder.
  readonly inner: boolean;
}
export interface Band {
  readonly top: number;
  readonly bottom: number;
}
// Where everything stands: each card, file of an open folder, and name at the edge by the ID a
// line's end carries, the card that holds each file, and the rows of cards from top to bottom.
export interface Frame {
  readonly rects: ReadonlyMap<string, Rect>;
  readonly holder: ReadonlyMap<string, string>;
  readonly bands: readonly Band[];
  readonly bandOf: ReadonlyMap<string, number>;
  // Where the cards end at the right.
  readonly right: number;
  readonly space: number;
}

type Side = "top" | "bottom";
const TRACK = 5;
const GUTTER_AT = 8;
const GUTTER_STEP = 8;
// Right of an open folder's files: lines between its files bend within the first 16 pixels, lines
// that leave it run beyond them.
export const MARGIN = 48;
const SLOT_AT = 20;
const SLOT_STEP = 4;
const SLOT_END = 3;

const strokeWidth = (count: number) => Math.min(7, 1.2 + 1.2 * Math.log2(count));

const dOf = (points: readonly Point[]) =>
  points.map((point, at) => `${at === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

// The middle of the longest segment.
function middleOf(points: readonly Point[]): Point {
  let best: Point = points[0] ?? { x: 0, y: 0 };
  let length = -1;
  points.slice(1).forEach((to, at) => {
    const from = points[at];
    if (!from) return;
    const size = Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
    if (size > length) {
      length = size;
      best = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    }
  });
  return best;
}

interface Route {
  readonly line: FolderLine;
  readonly exit: Side;
  readonly entry: Side;
  readonly exitGap: number;
  readonly entryGap: number;
}

export function strokesOf(lines: readonly FolderLine[], frame: Frame) {
  const { rects, holder, bands, bandOf } = frame;
  const holderOf = (id: string) => holder.get(id) ?? id;
  const known = lines.filter((line) => rects.has(line.from) && rects.has(line.to));
  const inner = known.filter(
    (line) => holder.has(line.from) && holderOf(line.from) === holderOf(line.to),
  );
  const routed = known.flatMap((line): Route[] => {
    const from = bandOf.get(holderOf(line.from));
    const to = bandOf.get(holderOf(line.to));
    if (from === undefined || to === undefined || holderOf(line.from) === holderOf(line.to))
      return [];
    if (to > from) return [{ line, exit: "bottom", entry: "top", exitGap: from + 1, entryGap: to }];
    if (to < from) return [{ line, exit: "top", entry: "bottom", exitGap: from, entryGap: to + 1 }];
    return [{ line, exit: "top", entry: "top", exitGap: from, entryGap: to }];
  });

  const count = new Map<string, number>();
  const taken = new Map<string, number>();
  const tally = (key: string) => count.set(key, (count.get(key) ?? 0) + 1);
  const next = (key: string) => {
    const at = taken.get(key) ?? 0;
    taken.set(key, at + 1);
    return at;
  };
  const places = (id: string, side: Side) =>
    holder.has(id) ? [`${id}|right`, `${holderOf(id)}|${side}`] : [`${id}|${side}`];
  for (const route of routed) {
    for (const key of places(route.line.from, route.exit)) tally(key);
    for (const key of places(route.line.to, route.entry)) tally(key);
  }

  // The points from the end of a line to the edge of its card.
  const reach = (id: string, side: Side): Point[] => {
    const rect = rects.get(id);
    if (!rect) return [];
    if (!holder.has(id)) {
      const key = `${id}|${side}`;
      const share = (next(key) + 1) / ((count.get(key) ?? 1) + 1);
      return [{ x: rect.x + rect.width * share, y: rect.y + (side === "top" ? 0 : rect.height) }];
    }
    const card = rects.get(holderOf(id));
    const [along, slot] = places(id, side);
    if (!card || !along || !slot) return [];
    const share = (next(along) + 1) / ((count.get(along) ?? 1) + 1);
    const y = rect.y + rect.height * share;
    const start = rect.x + rect.width;
    const x = Math.min(start + SLOT_AT + next(slot) * SLOT_STEP, card.x + card.width - SLOT_END);
    return [
      { x: start, y },
      { x, y },
      { x, y: card.y + (side === "top" ? 0 : card.height) },
    ];
  };

  const tracks = new Map<number, number>();
  for (const route of routed)
    for (const gap of new Set([route.exitGap, route.entryGap]))
      tracks.set(gap, (tracks.get(gap) ?? 0) + 1);
  const rank = new Map<number, number>();
  // The next free track in the gap above row `gap` of cards, from the middle of the gap outwards.
  const track = (gap: number) => {
    const low = gap === 0 ? 0 : (bands[gap - 1]?.bottom ?? 0);
    const high =
      gap >= bands.length
        ? (bands[bands.length - 1]?.bottom ?? 0) + frame.space
        : (bands[gap]?.top ?? 0);
    const many = tracks.get(gap) ?? 1;
    const at = rank.get(gap) ?? 0;
    rank.set(gap, at + 1);
    const step = Math.max(2, Math.min(TRACK, (high - low - 8) / many));
    return (low + high) / 2 + (at - (many - 1) / 2) * step;
  };

  let gutters = 0;
  const strokes: Stroke[] = routed.map((route) => {
    const { line } = route;
    const start = reach(line.from, route.exit);
    const end = reach(line.to, route.entry);
    const a = start[start.length - 1] ?? { x: 0, y: 0 };
    const b = end[end.length - 1] ?? { x: 0, y: 0 };
    const out = track(route.exitGap);
    const long = route.exitGap !== route.entryGap;
    const back = long ? track(route.entryGap) : out;
    const gutter = frame.right + GUTTER_AT + (long ? gutters++ : 0) * GUTTER_STEP;
    const path: Point[] = [
      ...start,
      { x: a.x, y: out },
      ...(long
        ? [
            { x: gutter, y: out },
            { x: gutter, y: back },
          ]
        : []),
      { x: b.x, y: back },
      ...end.reverse(),
    ];
    const points = path.filter((point, at) => {
      const before = path[at - 1];
      return !before || before.x !== point.x || before.y !== point.y;
    });
    return {
      id: `${line.from}>${line.to}`,
      line,
      points,
      d: dOf(points),
      label: middleOf(points),
      width: strokeWidth(line.count),
      inner: false,
    };
  });

  const within = inner.flatMap((line, at): Stroke[] => {
    const from = rects.get(line.from);
    const to = rects.get(line.to);
    if (!from || !to) return [];
    const x = Math.max(from.x + from.width, to.x + to.width);
    const bend = x + Math.min(16, 4 + 3 * at);
    const one = from.y + from.height / 2;
    const two = to.y + to.height / 2;
    const points = [
      { x, y: one },
      { x: bend, y: one },
      { x: bend, y: two },
      { x, y: two },
    ];
    return [
      {
        id: `${line.from}>${line.to}`,
        line,
        points,
        d: dOf(points),
        label: { x: bend, y: (one + two) / 2 },
        width: strokeWidth(line.count),
        inner: true,
      },
    ];
  });
  return [...strokes, ...within];
}
