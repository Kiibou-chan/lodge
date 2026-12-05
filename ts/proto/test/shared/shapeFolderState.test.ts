import { describe, expect, test } from "bun:test";
import { folderMap, toggled } from "../../shared/shapeFolders.ts";
import { lineState } from "../../web/screens/shape/map/lineState.ts";
import { shelfGraph } from "./shelfFolders.ts";

describe("opening and closing a folder", () => {
  test("selecting a folder opens it, and selecting it again closes it", () => {
    const opened = toggled(new Set(), "folder:src/core");
    expect(opened.has("folder:src/core")).toBe(true);
    expect(
      folderMap(shelfGraph(), opened).cards.find((c) => c.id === "folder:src/core")?.open,
    ).toBe(true);
    const closed = toggled(opened, "folder:src/core");
    expect(closed.has("folder:src/core")).toBe(false);
    expect(
      folderMap(shelfGraph(), closed).cards.find((c) => c.id === "folder:src/core")?.open,
    ).toBe(false);
  });

  test("the set it was given is not changed", () => {
    const before = new Set(["folder:src/io"]);
    toggled(before, "folder:src/core");
    expect([...before]).toEqual(["folder:src/io"]);
  });
});

describe("picking a name inside an open folder", () => {
  const graph = shelfGraph();
  const key = "src/core/check.ts:check";
  const open = folderMap(graph, new Set(["folder:src/core"]));
  const stateOf = (pick: Parameters<typeof lineState>[1], id: string) => {
    const line = open.lines.find((each) => `${each.from}>${each.to}` === id);
    if (!line) throw new Error(`No line ${id}`);
    return lineState(graph, pick, null, "all", line);
  };

  test("the lines of its uses and users stand out, and the others do not", () => {
    const pick = { kind: "name", key } as const;
    expect(stateOf(pick, "file:src/core/load.ts>file:src/core/check.ts").picked).toBe(true);
    expect(stateOf(pick, "file:src/core/check.ts>file:src/core/parse.ts").picked).toBe(true);
    expect(stateOf(pick, "file:src/core/load.ts>file:src/core/parse.ts").picked).toBe(false);
  });

  test("nothing stands out with nothing picked", () => {
    expect(stateOf(null, "file:src/core/load.ts>file:src/core/check.ts").picked).toBe(false);
  });
});
