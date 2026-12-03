// The columns of a drawing too wide for its room, in bands one under another. Each band is laid
// out on its own, and the lines between bands run beside the boxes they join (`across.ts`).
import { type Across, across, LANE, OUT, type Placed } from "./across.ts";
import { type Box, type End, type Laid, type Link, layOut, partOf } from "./layout.ts";

// The room a band's layout keeps at its sides, and at its top and bottom.
const SIDES = 36;
const ENDS = 12;

// The boxes of some columns and the lines between them, laid out as a band `top` down.
function band(boxes: readonly Box[], links: readonly Link[], columns: readonly number[], top = 0) {
  const own = new Set(boxes.filter((box) => columns.includes(box.column)).map((box) => box.id));
  return layOut(
    boxes.filter((box) => own.has(box.id)),
    links.filter((link) => own.has(link.from.box) && own.has(link.to.box)),
    { top },
  );
}

// The columns of each band: as many as fit the room side by side, at least one.
async function bandsOf(boxes: readonly Box[], links: readonly Link[], room: number) {
  const bands: number[][] = [];
  for (const column of [...new Set(boxes.map((box) => box.column))].sort((a, b) => a - b)) {
    const last = bands.at(-1);
    if (last && (await band(boxes, links, [...last, column])).width <= room) last.push(column);
    else bands.push([column]);
  }
  return bands;
}

// The boxes in bands of columns that fit the room, with the lines within each band and between.
export async function inBands(
  boxes: readonly Box[],
  links: readonly Link[],
  room: number,
): Promise<Laid> {
  const bands = await bandsOf(boxes, links, room);
  const bandOf = new Map(
    boxes.map((box) => [box.id, bands.findIndex((band) => band.includes(box.column))]),
  );
  const bandAt = (end: End) => bandOf.get(end.box) ?? 0;
  // Each line between bands, from the end in the upper band to the end in the lower one; the
  // lines of one group share their way.
  const crossing: Across[] = links.flatMap((link) => {
    if (bandAt(link.from) === bandAt(link.to)) return [];
    const forth = bandAt(link.from) < bandAt(link.to);
    const [upper, lower] = forth ? [link.from, link.to] : [link.to, link.from];
    return [{ link, forth, upper, lower, group: `${upper.box}>${lower.box}|${forth}` }];
  });
  const groups = bands.map((_, index) => [
    ...new Set(crossing.filter((each) => bandAt(each.lower) === index).map((each) => each.group)),
  ]);
  // Each band starts where the one above it ends, further down by a lane for each group of lines
  // along the gap above it.
  const laid: Laid[] = [];
  for (const [index, columns] of bands.entries()) {
    const top = (laid.at(-1)?.height ?? 0) + (index > 0 ? (groups[index]?.length ?? 0) * LANE : 0);
    laid.push(await band(boxes, links, columns, top));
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
  const lines = across(
    crossing,
    placed,
    middle,
    groups.map((names, index) => ({ top: (laid[index - 1]?.height ?? 0) - ENDS, groups: names })),
  );
  return {
    width: Math.max(...laid.map((each) => each.width), lines.right + SIDES - OUT),
    height: laid.at(-1)?.height ?? 0,
    at: new Map([...placed].map(([id, at]) => [id, { x: at.x, y: at.y }])),
    strokes: [...laid.flatMap((each) => each.strokes), ...lines.strokes],
  };
}
