import { describe, expect, test } from "bun:test";
import type { FolderCard } from "../../shared/shapeFolders.ts";
import { folderMap } from "../../shared/shapeFolders.ts";
import { FILE_HEAD, folderLayout, HEAD, ROW } from "../../web/screens/shape/map/folderLayout.ts";
import { shelfEdgeGraph, shelfGraph } from "./shelfFolders.ts";

const lengthOf = () => 8;
const bare = (id: string, row: number): FolderCard => ({
  id,
  path: id.slice(id.indexOf(":") + 1),
  kind: "folder",
  files: [],
  names: 0,
  row,
  aside: false,
  open: false,
});

describe("the folder map's places", () => {
  test("cards stand in rows from top to bottom, and the card that stands aside last", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    const top = new Map(laid.cards.map((each) => [each.card.id, each.rect.y]));
    const at = (id: string) => top.get(id) ?? Number.NaN;
    expect(at("file:src/index.ts")).toBeLessThan(at("folder:src/io"));
    expect(at("folder:src/io")).toBeLessThan(at("folder:src/core"));
    expect(at("folder:src/core")).toBeLessThan(at("folder:src/lone"));
  });

  test("a line between folders leaves the lower edge of the upper one and meets the upper edge of the lower one", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    const io = laid.cards.find((each) => each.card.id === "folder:src/io")?.rect;
    const core = laid.cards.find((each) => each.card.id === "folder:src/core")?.rect;
    const stroke = laid.strokes.find((each) => each.id === "folder:src/io>folder:src/core");
    const start = stroke?.points[0];
    const end = stroke?.points.at(-1);
    expect(start?.y).toBe((io?.y ?? 0) + (io?.height ?? 0));
    expect(start?.x ?? Number.NaN).toBeGreaterThan(io?.x ?? Number.NaN);
    expect(start?.x ?? Number.NaN).toBeLessThan((io?.x ?? 0) + (io?.width ?? 0));
    expect(end?.y).toBe(core?.y ?? Number.NaN);
    expect(end?.x ?? Number.NaN).toBeGreaterThan(core?.x ?? Number.NaN);
    expect(end?.x ?? Number.NaN).toBeLessThan((core?.x ?? 0) + (core?.width ?? 0));
  });

  test("a line is wider for more lines between names", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    const width = (id: string) => laid.strokes.find((each) => each.id === id)?.width ?? 0;
    expect(width("file:src/index.ts>folder:src/core")).toBeGreaterThan(
      width("folder:src/io>folder:src/core"),
    );
  });

  test("cards fall to one column at 340 pixels, and the drawing stays inside the room", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 340);
    expect(new Set(laid.cards.map((each) => each.rect.x)).size).toBe(1);
    expect(laid.width).toBeLessThanOrEqual(340);
  });

  test("cards of one row stand side by side at 1200 pixels, inside the room", () => {
    const map = { cards: [0, 1, 2, 3].map((at) => bare(`folder:a${at}`, 0)), lines: [], edge: [] };
    const laid = folderLayout(map, lengthOf, 1200);
    expect(new Set(laid.cards.map((each) => each.rect.x)).size).toBeGreaterThan(1);
    expect(new Set(laid.cards.map((each) => each.rect.y)).size).toBe(1);
    expect(laid.width).toBeLessThanOrEqual(1200);
  });

  test("a closed card's height counts its border", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    for (const each of laid.cards) {
      const rows = [...each.rows.values()].reduce((sum, row) => sum + row, 0);
      const aside = each.card.aside ? ROW : 0;
      const head = each.card.kind === "file" ? FILE_HEAD : HEAD;
      expect(each.rect.height).toBe(2 + head + rows + aside);
    }
  });

  test("a long name wraps, and the card's height follows the wrapped rows", () => {
    const map = folderMap(shelfGraph(), new Set(["folder:src/core"]));
    const short = folderLayout(map, () => 10, 1200);
    const long = folderLayout(map, () => 200, 1200);
    const core = (laid: typeof short) =>
      laid.cards.find((each) => each.card.id === "folder:src/core");
    expect(core(long)?.rect.height ?? 0).toBeGreaterThan(core(short)?.rect.height ?? 0);
    expect(Math.max(...(core(long)?.rows.values() ?? []))).toBeGreaterThan(ROW);
    const files = [...(core(long)?.files.values() ?? [])];
    const last = files.at(-1);
    expect((last?.y ?? 0) + (last?.height ?? 0)).toBeLessThan(core(long)?.rect.height ?? 0);
  });

  test("where hover is not available the rows are 40 pixels or more, the heads too", () => {
    const map = folderMap(shelfGraph(), new Set(["folder:src/core"]));
    const touch = folderLayout(map, lengthOf, 600, 40);
    const mouse = folderLayout(map, lengthOf, 600);
    for (const each of touch.cards)
      for (const height of each.rows.values()) expect(height).toBeGreaterThanOrEqual(40);
    expect(HEAD).toBeGreaterThanOrEqual(40);
    expect(touch.height).toBeGreaterThan(mouse.height);
  });

  test("an open folder is taller, with its files placed inside it", () => {
    const shut = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    const opened = folderLayout(
      folderMap(shelfGraph(), new Set(["folder:src/core"])),
      lengthOf,
      1200,
    );
    const height = (laid: typeof shut) =>
      laid.cards.find((each) => each.card.id === "folder:src/core")?.rect.height ?? 0;
    expect(height(opened)).toBeGreaterThan(height(shut));
    const core = opened.cards.find((each) => each.card.id === "folder:src/core");
    expect([...(core?.files.keys() ?? [])]).toEqual([
      "file:src/core/load.ts",
      "file:src/core/check.ts",
      "file:src/core/parse.ts",
    ]);
  });

  test("every card is as wide as the longest path, so that no path is cut", () => {
    const long = "src/features/seed-shelf/labels/print-labels-for-packets.test.ts";
    const map = folderMap(shelfGraph(), new Set());
    const [first, ...rest] = map.cards;
    if (!first) throw new Error("The shelf has no cards.");
    const wide = { ...map, cards: [{ ...first, path: long }, ...rest] };
    const laid = folderLayout(wide, lengthOf, 1200);
    expect(laid.cards[0]?.rect.width ?? 0).toBeGreaterThanOrEqual(long.length * 7);
  });

  test("names of other plans and outside the code stand in an edge row below every level, each joined to its user", () => {
    const map = folderMap(shelfEdgeGraph(), new Set());
    expect([...map.edge]).toEqual(["ledger:lib/ledger.ts:post", "outside:shelfDb"]);
    const laid = folderLayout(map, lengthOf, 1200);
    const levels = laid.cards.filter((each) => !each.card.aside);
    const lowest = Math.max(...levels.map((each) => each.rect.y + each.rect.height));
    expect([...laid.edges.keys()]).toEqual([...map.edge]);
    for (const rect of laid.edges.values()) expect(rect.y).toBeGreaterThan(lowest);
    const render = levels.find((each) => each.card.id === "folder:src/io")?.rect;
    for (const key of map.edge) {
      const stroke = laid.strokes.find((each) => each.id === `folder:src/io>${key}`);
      const rect = laid.edges.get(key);
      expect(stroke?.line.edge).toBe(true);
      expect(stroke?.points[0]?.y).toBe((render?.y ?? 0) + (render?.height ?? 0));
      expect(stroke?.points.at(-1)?.y).toBe(rect?.y ?? Number.NaN);
    }
  });

  test("lines inside an open folder take no places of the lines that reach its files from outside", () => {
    const map = folderMap(shelfGraph(), new Set(["folder:src/core"]));
    const laid = folderLayout(map, lengthOf, 1200);
    const parse = laid.cards.find((each) => each.card.id === "folder:src/core");
    const file = parse?.files.get("file:src/core/parse.ts");
    const stroke = laid.strokes.find(
      (each) => each.id === "file:src/index.ts>file:src/core/parse.ts",
    );
    const middle = (parse?.rect.y ?? 0) + (file?.y ?? 0) + (file?.height ?? 0) / 2;
    expect(stroke?.points.at(-1)?.y).toBe(middle);
  });
});
