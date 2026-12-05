import { describe, expect, test } from "bun:test";
import { CARD_MIN, GAP, placeCards } from "../../web/screens/planpage/stepGrid.ts";
import { type Box, GUTTER, type Port, pathBetween } from "../../web/screens/planpage/tieRoute.ts";

// A made-up plan: a fans out to b, c, and f; b and c join in d; f is two rows below a, e three.
const rows = [["a"], ["b", "c"], ["d", "f"], ["e"]];
const ties = [
  ["a", "b"],
  ["a", "c"],
  ["a", "f"],
  ["b", "d"],
  ["c", "d"],
  ["d", "e"],
  ["a", "e"],
] as const;
const HEIGHTS: Readonly<Record<string, number>> = { a: 90, b: 120, c: 80, d: 100, f: 140, e: 90 };
const ROW_GAP = 48;

function layout(columns: number): ReadonlyMap<string, Box> {
  const under = new Map<string, string>();
  for (const [from, to] of ties) if (!under.has(to)) under.set(to, from);
  const spots = placeCards(rows, under, columns);
  const shift = columns === 1 ? GUTTER : 0;
  const tops: number[] = [];
  const boxes = new Map<string, Box>();
  for (let row = 0; row <= Math.max(...[...spots.values()].map((s) => s.row)); row += 1) {
    const ids = [...spots].filter(([, spot]) => spot.row === row).map(([id]) => id);
    tops[row] =
      row === 0
        ? 0
        : (tops[row - 1] ?? 0) +
          ROW_GAP +
          Math.max(
            ...[...spots].filter(([, s]) => s.row === row - 1).map(([id]) => HEIGHTS[id] ?? 0),
          );
    for (const id of ids) {
      const spot = spots.get(id);
      boxes.set(id, {
        left: shift + (spot?.column ?? 0) * (CARD_MIN + GAP),
        top: tops[row] ?? 0,
        width: CARD_MIN,
        height: HEIGHTS[id] ?? 0,
      });
    }
  }
  return boxes;
}

type Point = readonly [number, number];
// The points of a path of M, V, and H commands.
function points(path: string): Point[] {
  const found: Point[] = [];
  let x = 0;
  let y = 0;
  for (const [, command, value, second] of path.matchAll(/([MVH]) ?(-?[\d.]+)(?: (-?[\d.]+))?/g)) {
    if (command === "M") [x, y] = [Number(value), Number(second)];
    if (command === "V") y = Number(value);
    if (command === "H") x = Number(value);
    found.push([x, y]);
  }
  return found;
}
const portOf = (tie: readonly [string, string]): [Port, Port] => {
  const out = ties.filter((each) => each[0] === tie[0]);
  const into = ties.filter((each) => each[1] === tie[1]);
  return [
    [out.findIndex((each) => each[1] === tie[1]), out.length],
    [into.findIndex((each) => each[0] === tie[0]), into.length],
  ];
};

const crosses = (a: Point, b: Point, box: Box) => {
  const [left, right] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [top, bottom] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  return (
    right > box.left &&
    left < box.left + box.width &&
    bottom > box.top &&
    top < box.top + box.height
  );
};

describe.each([3, 1])("the lines of a plan at %i columns", (columns) => {
  const boxes = layout(columns);
  const rowOf = (id: string) => rows.findIndex((row) => row.includes(id));

  test.each(ties.filter(([from, to]) => rowOf(to) - rowOf(from) > 1))(
    "the line %s to %s runs through the gaps, behind no card",
    (from, to) => {
      const tie = [from, to] as const;
      const [out, into] = portOf(tie);
      const path = pathBetween(boxes, tie[0], tie[1], out, into);
      const steps = points(path);
      for (let at = 1; at < steps.length; at += 1)
        for (const box of boxes.values())
          expect(crosses(steps[at - 1] as Point, steps[at] as Point, box)).toBe(false);
      expect(steps.length).toBeGreaterThan(2);
    },
  );

  const path = (tie: readonly [string, string]) =>
    pathBetween(boxes, tie[0], tie[1], ...portOf(tie));
  // Where a path starts, and where it ends: the last x it was at, and the last y.
  const start = (d: string) => /^M ([\d.]+) ([\d.]+)/.exec(d)?.slice(1).map(Number) as number[];
  const end = (d: string) =>
    d.includes("C")
      ? (/ ([\d.]+) ([\d.]+)$/.exec(d)?.slice(1).map(Number) as number[])
      : [...(points(d).at(-1) ?? [0, 0])];

  test.each(ties)(
    "the line %s to %s leaves the bottom of the one and ends at the top of the other",
    (from, to) => {
      const tie = [from, to] as const;
      const source = boxes.get(from) as Box;
      const target = boxes.get(to) as Box;
      const [x1, y1] = start(path(tie)) as [number, number];
      const [x2, y2] = end(path(tie)) as [number, number];
      expect(y1).toBe(source.top + source.height);
      expect(x1).toBeGreaterThan(source.left);
      expect(x1).toBeLessThan(source.left + source.width);
      expect(y2).toBe(target.top);
      expect(x2).toBeGreaterThan(target.left);
      expect(x2).toBeLessThan(target.left + target.width);
    },
  );

  test("lines on one edge meet it at different points", () => {
    const out = ties.filter(([from]) => from === "a").map((tie) => start(path(tie))[0]);
    const into = ties.filter(([, to]) => to === "d").map((tie) => end(path(tie))[0]);
    expect(new Set(out).size).toBe(out.length);
    expect(new Set(into).size).toBe(into.length);
  });
});
