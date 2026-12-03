// The columns of a drawing too wide for its room, in bands one under another. Each band is laid
// out on its own; a line between two bands leaves its row beside its box, runs along the gap above
// the lower band, and comes in beside the other box, so that it stays between the boxes it joins.
import type { Point } from "../../../parts/layout/elk.ts";
import { type Box, type End, type Laid, type Link, layOut, partOf, type Stroke } from "./layout.ts";

// The room a band's layout keeps at its sides, and at its top and bottom.
const SIDES = 36;
const ENDS = 12;
// How far a line runs out of its row before it turns, the room between two lines running side by
// side, and the radius of a turn.
const OUT = 10;
const LANE = 6;
const TURN = 6;

interface Placed {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly band: number;
}

// The columns of each band: as many as fit the room side by side, by their places in one row.
function bandsOf(boxes: readonly Box[], flat: Laid, room: number): number[][] {
  const span = new Map<number, { left: number; right: number }>();
  for (const box of boxes) {
    const x = flat.at.get(box.id)?.x ?? 0;
    const was = span.get(box.column) ?? { left: x, right: x + box.width };
    span.set(box.column, {
      left: Math.min(was.left, x),
      right: Math.max(was.right, x + box.width),
    });
  }
  const bands: number[][] = [];
  let left = 0;
  for (const column of [...span.keys()].sort((one, two) => one - two)) {
    const { left: from, right } = span.get(column) ?? { left: 0, right: 0 };
    const band = bands.at(-1);
    if (band && right - left + 2 * SIDES <= room) band.push(column);
    else {
      bands.push([column]);
      left = from;
    }
  }
  return bands;
}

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
    const into = {
      x: corner.x - ((corner.x - from.x) / before) * r,
      y: corner.y - ((corner.y - from.y) / before) * r,
    };
    const out = {
      x: corner.x + ((to.x - corner.x) / after) * r,
      y: corner.y + ((to.y - corner.y) / after) * r,
    };
    d += ` L ${at(into)} Q ${at(corner)} ${at(out)}`;
  });
  return d;
}

// The index of `key` among the keys counted under `under`, counting it in where it is new.
function counter() {
  const seen = new Map<string, string[]>();
  return (under: string, key: string) => {
    const keys = seen.get(under) ?? [];
    if (!keys.includes(key)) keys.push(key);
    seen.set(under, keys);
    return keys.indexOf(key);
  };
}

export async function inBands(
  boxes: readonly Box[],
  links: readonly Link[],
  flat: Laid,
  room: number,
): Promise<Laid> {
  const bands = bandsOf(boxes, flat, room);
  const bandOf = new Map(
    boxes.map((box) => [box.id, bands.findIndex((band) => band.includes(box.column))]),
  );
  const band = (end: End) => bandOf.get(end.box) ?? 0;
  // Each line between bands, from the end in the upper band to the end in the lower one; the
  // lines of one group share their way.
  const across = links.flatMap((link) => {
    if (band(link.from) === band(link.to)) return [];
    const forth = band(link.from) < band(link.to);
    const [upper, lower] = forth ? [link.from, link.to] : [link.to, link.from];
    return [{ link, forth, upper, lower, group: `${upper.box}>${lower.box}|${forth}` }];
  });
  const groups = bands.map((_, index) => [
    ...new Set(across.filter((each) => band(each.lower) === index).map((each) => each.group)),
  ]);
  // Each band starts where the one above it ends, further down by a lane for each group of lines
  // along the gap above it.
  const laid: Laid[] = [];
  const tops: number[] = [];
  for (const [index] of bands.entries()) {
    const top = (laid.at(-1)?.height ?? 0) + (index > 0 ? (groups[index]?.length ?? 0) * LANE : 0);
    tops.push(top);
    laid.push(
      await layOut(
        boxes.filter((box) => bandOf.get(box.id) === index),
        links.filter((link) => band(link.from) === index && band(link.to) === index),
        { top },
      ),
    );
  }
  const placed = new Map<string, Placed>();
  for (const box of boxes) {
    const index = bandOf.get(box.id) ?? 0;
    const at = laid[index]?.at.get(box.id);
    if (at)
      placed.set(box.id, {
        ...at,
        width: box.width,
        height: box.rows.reduce((sum, height) => sum + height, box.head),
        band: index,
      });
  }
  const byId = new Map(boxes.map((box) => [box.id, box]));
  const middle = (end: End) => {
    const box = byId.get(end.box);
    const part = box ? partOf(box, end.row) : { y: 0, height: 0 };
    return (placed.get(end.box)?.y ?? 0) + part.y + part.height / 2;
  };
  const rightLane = counter();
  const leftLane = counter();
  let right = Math.max(...laid.map((each) => each.width));
  const drawn: Stroke[] = [];
  for (const { link, forth, upper, lower, group } of across) {
    const top = placed.get(upper.box);
    const bottom = placed.get(lower.box);
    if (!top || !bottom) continue;
    // A line runs down beside the upper box, right of the boxes under it in its band and of every
    // box of the bands between, and up beside the lower box, left of the boxes above it in its band.
    const passed = [...placed.values()].filter(
      (other) =>
        (other.band === top.band && other.y > top.y && other.x < top.x + top.width + OUT) ||
        (other.band > top.band && other.band < bottom.band),
    );
    const xr =
      Math.max(top.x + top.width, ...passed.map((other) => other.x + other.width)) +
      OUT +
      rightLane(upper.box, group) * LANE;
    const above = [...placed.values()].filter(
      (other) =>
        other.band === bottom.band && other.y < bottom.y && other.x + other.width > bottom.x - OUT,
    );
    const xl =
      Math.min(bottom.x, ...above.map((other) => other.x)) -
      OUT -
      leftLane(lower.box, group) * LANE;
    // The gap runs from the lowest box of the band above to the highest of the band below.
    const lanes = groups[bottom.band] ?? [];
    const gap = (tops[bottom.band] ?? 0) - ENDS - lanes.length * LANE;
    const yg =
      gap + ((2 * ENDS + lanes.length * LANE) * (lanes.indexOf(group) + 1)) / (lanes.length + 1);
    right = Math.max(right, xr + SIDES - OUT);
    drawn.push({
      id: `across|${link.id}`,
      links: [link.id],
      d: turning([
        { x: top.x + top.width, y: middle(upper) },
        { x: xr, y: middle(upper) },
        { x: xr, y: yg },
        { x: xl, y: yg },
        { x: xl, y: middle(lower) },
        { x: bottom.x, y: middle(lower) },
      ]),
      head: forth ? "end" : "start",
      tail: forth ? "start" : "end",
    });
  }
  return {
    width: right,
    height: laid.at(-1)?.height ?? 0,
    at: new Map([...placed].map(([id, at]) => [id, { x: at.x, y: at.y }])),
    strokes: [...laid.flatMap((each) => each.strokes), ...drawn],
  };
}
