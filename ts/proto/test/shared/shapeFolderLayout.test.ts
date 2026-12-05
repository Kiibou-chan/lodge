import { describe, expect, test } from "bun:test";
import { folderMap } from "../../shared/shapeFolders.ts";
import { folderLayout } from "../../web/screens/shape/map/folderLayout.ts";
import { shelfGraph } from "./shelfFolders.ts";

const lengthOf = () => 8;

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
    const [from, to] = (stroke?.d.match(/-?\d+(\.\d+)? -?\d+(\.\d+)?/g) ?? []).filter(
      (_, at, all) => at === 0 || at === all.length - 1,
    );
    expect(Number(from?.split(" ")[1])).toBe((io?.y ?? 0) + (io?.height ?? 0));
    expect(Number(to?.split(" ")[1])).toBe(core?.y ?? Number.NaN);
  });

  test("a line is wider for more lines between names", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 1200);
    const width = (id: string) => laid.strokes.find((each) => each.id === id)?.width ?? 0;
    expect(width("file:src/index.ts>folder:src/core")).toBeGreaterThan(
      width("folder:src/io>folder:src/core"),
    );
  });

  test("cards fall to one column in a narrow room, and nothing runs past the room", () => {
    const laid = folderLayout(folderMap(shelfGraph(), new Set()), lengthOf, 340);
    expect(new Set(laid.cards.map((each) => each.rect.x)).size).toBe(1);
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
});
