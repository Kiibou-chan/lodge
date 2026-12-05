import { describe, expect, test } from "bun:test";
import { folderMap } from "../../shared/shapeFolders.ts";
import { shelfEdgeGraph, shelfGraph } from "./shelfFolders.ts";

describe("the shape's folders", () => {
  test("a folder is the directory of its files, and a file under the top folder is a card of its own", () => {
    const { cards } = folderMap(shelfGraph(), new Set());
    expect(cards.map((card) => [card.id, card.kind, card.files.length, card.names])).toEqual([
      ["file:src/index.ts", "file", 1, 1],
      ["folder:src/io", "folder", 1, 1],
      ["folder:src/core", "folder", 3, 4],
      ["folder:src/lone", "folder", 1, 1],
    ]);
  });

  test("a line between two folders counts the lines between their names, and none is drawn inside a closed folder", () => {
    const { lines } = folderMap(shelfGraph(), new Set());
    expect(lines.map((line) => [line.from, line.to, line.count])).toEqual([
      ["file:src/index.ts", "folder:src/core", 2],
      ["file:src/index.ts", "folder:src/io", 1],
      ["folder:src/io", "folder:src/core", 1],
    ]);
  });

  test("folders stand in rows from the ones nothing uses to the ones that use nothing", () => {
    const { cards } = folderMap(shelfGraph(), new Set());
    const row = new Map(cards.map((card) => [card.id, card.row]));
    expect([
      row.get("file:src/index.ts"),
      row.get("folder:src/io"),
      row.get("folder:src/core"),
    ]).toEqual([0, 1, 2]);
  });

  test("a folder that neither uses nor is used stands aside", () => {
    const { cards } = folderMap(shelfGraph(), new Set());
    expect(cards.filter((card) => card.aside).map((card) => card.id)).toEqual(["folder:src/lone"]);
  });

  test("opening a folder gives its files in rows from user to used, and the lines between them", () => {
    const { cards, lines } = folderMap(shelfGraph(), new Set(["folder:src/core"]));
    const core = cards.find((card) => card.id === "folder:src/core");
    expect(core?.open).toBe(true);
    expect(core?.files.map((each) => each.path)).toEqual([
      "src/core/load.ts",
      "src/core/check.ts",
      "src/core/parse.ts",
    ]);
    expect(core?.files.map((each) => each.row)).toEqual([0, 1, 2]);
    expect(lines.map((line) => [line.from, line.to, line.count])).toEqual([
      ["file:src/index.ts", "file:src/core/load.ts", 1],
      ["file:src/index.ts", "folder:src/io", 1],
      ["file:src/index.ts", "file:src/core/parse.ts", 1],
      ["file:src/core/load.ts", "file:src/core/parse.ts", 1],
      ["file:src/core/load.ts", "file:src/core/check.ts", 1],
      ["file:src/core/check.ts", "file:src/core/parse.ts", 1],
      ["folder:src/io", "file:src/core/check.ts", 1],
    ]);
  });
});

describe("a line that starts at no name of the shape", () => {
  test("is skipped", () => {
    const graph = shelfGraph();
    const first = graph.lines[0];
    if (!first) throw new Error("The shelf has no lines.");
    const ghost = {
      ...graph,
      lines: [...graph.lines, { ...first, key: "ghost", from: "ghost:x" }],
    };
    expect(folderMap(ghost, new Set()).lines).toEqual(folderMap(graph, new Set()).lines);
  });
});

describe("names at the edge", () => {
  test("lines to names of other plans and outside the code reach the edge, and the folder that uses them is not aside", () => {
    const map = folderMap(shelfEdgeGraph(), new Set());
    expect(map.edge).toEqual(["ledger:lib/ledger.ts:post", "outside:shelfDb"]);
    expect(map.lines.filter((line) => line.edge).map((line) => [line.from, line.to])).toEqual([
      ["folder:src/io", "ledger:lib/ledger.ts:post"],
      ["folder:src/io", "outside:shelfDb"],
    ]);
  });
});
