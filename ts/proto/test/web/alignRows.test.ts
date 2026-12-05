import { describe, expect, test } from "bun:test";
import type { Layout } from "../../web/parts/layout/elk.ts";
import { alignRows } from "../../web/screens/planpage/alignRows.ts";

const at = (x: number, y: number, height: number) => ({ x, y, width: 240, height });
const made: Layout = {
  width: 800,
  height: 400,
  nodes: new Map([
    ["a", at(12, 52, 60)],
    ["b", at(268, 12, 100)],
    ["c", at(12, 160, 80)],
    ["d", at(268, 170, 60)],
  ]),
  edges: new Map([
    ["a>c", [{ start: { x: 100, y: 112 }, bends: [{ x: 100, y: 130 }], end: { x: 100, y: 160 } }]],
  ]),
};
const rows = [
  ["a", "b"],
  ["c", "d"],
];
const edges = [{ id: "a>c", from: "a", to: "c" }];

describe("the cards of a row share one top edge", () => {
  const aligned = alignRows(made, rows, edges);

  test("each card moves up to the top of the highest card of its row", () => {
    expect([...aligned.nodes].map(([id, node]) => [id, node.y])).toEqual([
      ["a", 12],
      ["b", 12],
      ["c", 160],
      ["d", 160],
    ]);
  });

  test("a line keeps leaving the bottom of its card and entering the top of its card", () => {
    const route = aligned.edges.get("a>c")?.[0];
    expect(route?.start).toEqual({ x: 100, y: 72 });
    expect(route?.end).toEqual({ x: 100, y: 160 });
    expect(route?.bends).toEqual([{ x: 100, y: 130 }]);
  });

  test("the drawing keeps its size and the cards keep theirs", () => {
    expect([aligned.width, aligned.height]).toEqual([800, 400]);
    expect(aligned.nodes.get("b")?.height).toBe(100);
  });
});
