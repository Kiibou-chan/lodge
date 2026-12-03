// The ways of the lines between two bands of a drawing. A line leaves its row at the right of the
// upper box and runs down beside the boxes under it; it comes in at the right of the lower box, or
// runs along the gap above the lower band and comes in at the left of the lower box, whichever is
// shorter. The lines of one group share their way; the groups that would run down side by side
// take lanes of their own, the shortest nearest the boxes.
import type { Point } from "../../../parts/layout/elk.ts";
import type { End, Link, Stroke } from "./layout.ts";

export interface Placed {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly band: number;
}
export interface Across {
  readonly link: Link;
  // Whether the line runs down, from the upper end to the lower one.
  readonly forth: boolean;
  readonly upper: End;
  readonly lower: End;
  readonly group: string;
}
export interface Gap {
  // Where the gap above a band starts, and the groups that run along it, in order.
  readonly top: number;
  readonly groups: readonly string[];
}

// How far a line runs out of its row before it turns, the room between two lines running side by
// side, and the radius of a turn.
export const OUT = 10;
export const LANE = 6;
const TURN = 6;
// The room between the gap's lanes and the boxes on either side of it.
const CLEAR = 12;

// A path through the points in straight lines, rounded at each turn.
function turning(points: readonly Point[]): string {
  const kept = points.filter((point, index) => {
    const before = points[index - 1];
    return !before || Math.abs(point.x - before.x) + Math.abs(point.y - before.y) > 0.5;
  });
  const at = (point: Point) => `${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
  const [first, ...rest] = kept;
  if (!first) return "";
  let d = `M ${at(first)}`;
  rest.forEach((corner, index) => {
    const from = kept[index] ?? first;
    const to = rest[index + 1];
    if (!to) {
      d += ` L ${at(corner)}`;
      return;
    }
    const before = Math.hypot(corner.x - from.x, corner.y - from.y);
    const after = Math.hypot(to.x - corner.x, to.y - corner.y);
    const r = Math.min(TURN, before / 2, after / 2);
    const step = (towards: Point, by: number, length: number) => ({
      x: corner.x + ((towards.x - corner.x) / length) * by,
      y: corner.y + ((towards.y - corner.y) / length) * by,
    });
    d += ` L ${at(step(from, r, before))} Q ${at(corner)} ${at(step(to, r, after))}`;
  });
  return d;
}

const lengthOf = (points: readonly Point[]) =>
  points
    .slice(1)
    .reduce(
      (sum, point, index) =>
        sum +
        Math.abs(point.x - (points[index]?.x ?? 0)) +
        Math.abs(point.y - (points[index]?.y ?? 0)),
      0,
    );

const rightOf = (some: readonly Placed[]) => Math.max(...some.map((one) => one.x + one.width));

// One line's way, with `x` the lane it runs down in.
interface Way {
  readonly line: Across;
  // The least x its lane can have, and the heights it runs down between.
  readonly base: number;
  readonly from: number;
  readonly to: number;
  readonly points: (x: number) => Point[];
}

function waysOf(
  line: Across,
  placed: ReadonlyMap<string, Placed>,
  middle: (end: End) => number,
  gap: Gap,
  left: number,
) {
  const top = placed.get(line.upper.box);
  const bottom = placed.get(line.lower.box);
  if (!top || !bottom) return null;
  const all = [...placed.values()];
  const y1 = middle(line.upper);
  const y2 = middle(line.lower);
  const passed = all.filter(
    (other) =>
      (other.band === top.band && other.y > top.y && other.x < top.x + top.width + OUT) ||
      (other.band > top.band && other.band < bottom.band),
  );
  const reach = rightOf([top, ...passed]);
  const over = all.filter((other) => other.band === bottom.band && other.y < bottom.y);
  const east: Way = {
    line,
    base: Math.max(reach, rightOf([bottom, ...over.filter((other) => other.x < reach + OUT)])),
    from: y1,
    to: y2,
    points: (x) => [
      { x: top.x + top.width, y: y1 },
      { x, y: y1 },
      { x, y: y2 },
      { x: bottom.x + bottom.width, y: y2 },
    ],
  };
  const xl =
    Math.min(
      bottom.x,
      ...over.filter((other) => other.x + other.width > bottom.x - OUT).map((other) => other.x),
    ) -
    OUT -
    left * LANE;
  const yg = gap.top + CLEAR + Math.max(0, gap.groups.indexOf(line.group)) * LANE;
  const west: Way = {
    line,
    base: reach,
    from: y1,
    to: yg,
    points: (x) => [
      { x: top.x + top.width, y: y1 },
      { x, y: y1 },
      { x, y: yg },
      { x: xl, y: yg },
      { x: xl, y: y2 },
      { x: bottom.x, y: y2 },
    ],
  };
  return { east, west };
}

// The strokes of the lines between bands, and the right edge they reach.
export function across(
  lines: readonly Across[],
  placed: ReadonlyMap<string, Placed>,
  middle: (end: End) => number,
  gaps: readonly Gap[],
): { readonly strokes: Stroke[]; readonly right: number } {
  const lefts = new Map<string, string[]>();
  const leftLane = (line: Across) => {
    const kept = lefts.get(line.lower.box) ?? [];
    if (!kept.includes(line.group)) kept.push(line.group);
    lefts.set(line.lower.box, kept);
    return kept.indexOf(line.group);
  };
  // Each group goes the way that is shorter for its lines together.
  const choices = new Map<string, { east: Way[]; west: Way[] }>();
  for (const line of lines) {
    const gap = gaps[placed.get(line.lower.box)?.band ?? 0] ?? { top: 0, groups: [] };
    const both = waysOf(line, placed, middle, gap, leftLane(line));
    if (!both) continue;
    const kept = choices.get(line.group) ?? { east: [], west: [] };
    kept.east.push(both.east);
    kept.west.push(both.west);
    choices.set(line.group, kept);
  }
  const total = (ways: readonly Way[]) =>
    ways.reduce((sum, way) => sum + lengthOf(way.points(way.base + OUT)), 0);
  const groups = [...choices.values()].map(({ east, west }) => {
    const ways = total(east) <= total(west) ? east : west;
    return {
      ways,
      base: Math.max(...ways.map((way) => way.base)),
      from: Math.min(...ways.map((way) => Math.min(way.from, way.to))),
      to: Math.max(...ways.map((way) => Math.max(way.from, way.to))),
    };
  });
  // Lanes: the shortest groups first, each in the first lane no group running beside it holds.
  const taken: { from: number; to: number; x: number }[] = [];
  const strokes: Stroke[] = [];
  let right = 0;
  for (const group of groups.sort((one, two) => one.to - one.from - (two.to - two.from))) {
    let x = group.base + OUT;
    const clashes = () =>
      taken.some(
        (other) =>
          other.from <= group.to + LANE &&
          group.from <= other.to + LANE &&
          Math.abs(other.x - x) < LANE,
      );
    while (clashes()) x += LANE;
    taken.push({ from: group.from, to: group.to, x });
    right = Math.max(right, x);
    for (const way of group.ways)
      strokes.push({
        id: `across|${way.line.link.id}`,
        links: [way.line.link.id],
        d: turning(way.points(x)),
        head: way.line.forth ? "end" : "start",
        tail: way.line.forth ? "start" : "end",
      });
  }
  return { strokes, right };
}
