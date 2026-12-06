/** @jsxImportSource preact */
import { describe, expect, mock, test } from "bun:test";
import { folderMap } from "../../shared/shapeFolders.ts";
import { folderLayout } from "../../web/screens/shape/map/folderLayout.ts";
import { shelfShape } from "../shared/shelfFolders.ts";
import "./jsx.ts";
import { html } from "./vdom.ts";

const shape = shelfShape();
const context = await import("../../web/screens/shape/context.ts");
mock.module("../../web/screens/shape/context.ts", () => ({
  ...context,
  useShape: () => ({
    project: "seeds",
    plan: shape.plan,
    plans: shape.plans,
    graph: shape.graph,
    pick: null,
    setPick: () => {},
    step: "all",
    setStep: () => {},
    rowId: (key: string) => key,
    lit: null,
    changes: null,
    checked: null,
  }),
}));
const { FolderCardView } = await import("../../web/screens/shape/map/FolderCardView.tsx");
const { MapLegend } = await import("../../web/screens/shape/map/MapLegend.tsx");

const laid = (row?: number, open = ["folder:src/core"]) =>
  folderLayout(folderMap(shape.graph, new Set(open)), () => 8, 1200, row);
const card = (all: ReturnType<typeof laid>, id: string) => {
  const placed = all.cards.find((each) => each.card.id === id);
  if (!placed) throw new Error(`No card ${id}`);
  return placed;
};

describe("an open folder's card", () => {
  test("each file stands at the top the layout gives it", () => {
    const placed = card(laid(), "folder:src/core");
    const markup = html(<FolderCardView placed={placed} row={22} onToggle={() => {}} />);
    const tops = [...markup.matchAll(/class="folder-file" style="[^"]*top:(-?[\d.]+)px/g)].map(
      (found) => Number(found[1]),
    );
    expect(tops).toEqual([...placed.files.values()].map((file) => file.y));
    expect(tops.length).toBe(3);
  });

  test("the files' holder takes no offset of its own", () => {
    const placed = card(laid(), "folder:src/core");
    const markup = html(<FolderCardView placed={placed} row={22} onToggle={() => {}} />);
    expect(markup).toMatch(/class="folder-files"(?! style)/);
  });

  test("a name's row is as high as the layout makes it, nothing less than the row height", () => {
    const placed = card(laid(40), "folder:src/core");
    const markup = html(<FolderCardView placed={placed} row={22} onToggle={() => {}} />);
    const heights = [
      ...markup.matchAll(/class="map-row[^"]*"[^>]*style="[^"]*height:([\d.]+)px/g),
    ].map((found) => Number(found[1]));
    expect(heights.length).toBeGreaterThan(3);
    for (const height of heights) expect(height).toBeGreaterThanOrEqual(40);
  });

  test("a closed folder lists its files in rows as high as the layout makes them", () => {
    const placed = card(laid(40, []), "folder:src/core");
    const markup = html(<FolderCardView placed={placed} row={22} onToggle={() => {}} />);
    const heights = [
      ...markup.matchAll(/class="map-row folder-name[^"]*"[^>]*style="[^"]*height:([\d.]+)px/g),
    ].map((found) => Number(found[1]));
    expect(heights).toEqual([...placed.rows.values()]);
  });
});

describe("the legend", () => {
  test("says that a folder opens when it is selected", () => {
    expect(html(<MapLegend arrow="a" />)).toContain("Select a folder to open it.");
  });
});
