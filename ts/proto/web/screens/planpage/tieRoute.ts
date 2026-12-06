export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}
// Which of `of` lines on one edge of a card a line is.
export type Port = readonly [number, number];

// The room left of the cards for lines to run in where the map has no gap between columns.
export const GUTTER = 24;

// Where along a card's edge the n-th of `of` lines meet it, so that lines to one card do not
// share a point.
const along = (box: Box, [n, of]: Port) => box.left + (box.width * (n + 1)) / (of + 1);

const bottom = (box: Box) => box.top + box.height;
const right = (box: Box) => box.left + box.width;

// The rows of cards as drawn: the cards whose tops start before the row above has ended share one.
function bands(boxes: Iterable<Box>): { top: number; bottom: number }[] {
  const found: { top: number; bottom: number }[] = [];
  for (const box of [...boxes].sort((a, b) => a.top - b.top)) {
    const last = found[found.length - 1];
    if (last && box.top < last.bottom) last.bottom = Math.max(last.bottom, bottom(box));
    else found.push({ top: box.top, bottom: bottom(box) });
  }
  return found;
}

// The columns' middles between: the x of each gap between neighbouring columns, or, with one
// column, the middle of the gutter left of it.
function gapsBetween(boxes: readonly Box[]): number[] {
  const columns = [...new Set(boxes.map((box) => box.left))].sort((a, b) => a - b);
  const gaps = columns.slice(1).map((left, at) => {
    const edge = Math.max(...boxes.filter((box) => box.left === columns[at]).map(right));
    return (edge + left) / 2;
  });
  return gaps.length > 0 ? gaps : [Math.min(...boxes.map((box) => box.left)) - GUTTER / 2];
}

// A line from the bottom of the card `from` to the top of the card `to`. Into the next row it is
// one curve; further down it runs down the gap below its card, along the gap to a gap between
// columns, down that, and along the gap above its target, so that no card hides it.
export function pathBetween(
  boxes: ReadonlyMap<string, Box>,
  from: string,
  to: string,
  out: Port,
  into: Port,
): string {
  const source = boxes.get(from) as Box;
  const target = boxes.get(to) as Box;
  const x1 = along(source, out);
  const y1 = bottom(source);
  const x2 = along(target, into);
  const y2 = target.top;
  const rows = bands(boxes.values());
  const below = rows.findIndex((row) => row.bottom >= y1);
  const above = rows.findIndex((row) => row.top >= y2) - 1;
  if (above - below <= 0) {
    const bend = Math.max(24, Math.abs(y2 - y1) / 2);
    return `M ${x1} ${y1} C ${x1} ${y1 + bend}, ${x2} ${y2 - bend}, ${x2} ${y2}`;
  }
  const down =
    (rows[below]?.bottom ?? y1) + ((rows[below + 1]?.top ?? y1) - (rows[below]?.bottom ?? y1)) / 2;
  const across = (rows[above]?.bottom ?? y2) + (y2 - (rows[above]?.bottom ?? y2)) / 2;
  const gap = gapsBetween([...boxes.values()]).reduce((best, x) =>
    Math.abs(x - x1) + Math.abs(x - x2) < Math.abs(best - x1) + Math.abs(best - x2) ? x : best,
  );
  return `M ${x1} ${y1} V ${down} H ${gap} V ${across} H ${x2} V ${y2}`;
}
