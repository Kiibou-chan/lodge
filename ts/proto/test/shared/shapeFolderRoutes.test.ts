import { describe, expect, test } from "bun:test";
import { folderMap } from "../../shared/shapeFolders.ts";
import {
  type FolderLaid,
  folderLayout,
  type Rect,
} from "../../web/screens/shape/map/folderLayout.ts";
import { shelfEdgeGraph } from "./shelfFolders.ts";

const lengthOf = () => 8;

// The box of each card and of each name at the edge, by the ID a line's end carries.
function boxes(laid: FolderLaid) {
  const all = new Map<string, Rect>();
  for (const each of laid.cards) {
    all.set(each.card.id, each.rect);
    for (const id of each.files.keys()) all.set(id, each.rect);
  }
  for (const [key, rect] of laid.edges) all.set(key, rect);
  return all;
}

// Whether the segment runs through the inside of the box.
function through(a: { x: number; y: number }, b: { x: number; y: number }, box: Rect) {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  return right > box.x && left < box.x + box.width && bottom > box.y && top < box.y + box.height;
}

describe("the lines between folders run through the gaps between cards", () => {
  for (const room of [340, 760, 1200])
    for (const open of [[], ["folder:src/core"], ["folder:src/core", "folder:src/io"]])
      test(`no segment crosses a card it does not join, at ${room} pixels with ${open.length} open`, () => {
        const map = folderMap(shelfEdgeGraph(), new Set(open));
        const laid = folderLayout(map, lengthOf, room);
        const all = boxes(laid);
        expect(laid.strokes.length).toBeGreaterThanOrEqual(5);
        for (const stroke of laid.strokes) {
          if (stroke.inner) continue;
          const own = new Set([all.get(stroke.line.from), all.get(stroke.line.to)]);
          for (const [id, box] of all) {
            if (own.has(box)) continue;
            stroke.points.slice(1).forEach((point, at) => {
              const from = stroke.points[at];
              if (from && through(from, point, box))
                throw new Error(`${stroke.id} crosses ${id} between point ${at} and ${at + 1}`);
            });
          }
        }
      });

  test("a line from the entry file to a folder two rows down has its end on the card's edge", () => {
    const laid = folderLayout(folderMap(shelfEdgeGraph(), new Set()), lengthOf, 1200);
    const stroke = laid.strokes.find((each) => each.id === "file:src/index.ts>folder:src/core");
    const core = laid.cards.find((each) => each.card.id === "folder:src/core")?.rect;
    expect(stroke?.points.length ?? 0).toBeGreaterThan(2);
    expect(stroke?.points.at(-1)?.y).toBe(core?.y ?? Number.NaN);
  });
});
