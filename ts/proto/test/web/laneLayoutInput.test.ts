import { describe, expect, test } from "bun:test";
import { layoutInput, rowsFor } from "../../web/screens/planpage/useLaneLayout.ts";

const size = { width: 240, height: 80 };

describe("what the step map hands to the layout", () => {
  test("every box stands in the partition of its row, and nothing is laid apart", () => {
    const input = layoutInput(
      [["a", "b"], ["c"], ["d", "e"]],
      { a: size, b: size, c: size, d: size, e: size },
      [{ id: "a>c", from: "a", to: "c" }],
    );
    expect(input.apart).toBe(false);
    expect(input.nodes.map((node) => [node.id, node.column])).toEqual([
      ["a", 0],
      ["b", 0],
      ["c", 1],
      ["d", 2],
      ["e", 2],
    ]);
    expect(input.order).toBeUndefined();
  });

  test("a step without a tie to anything is still in its row", () => {
    const input = layoutInput([["a", "b", "c"], ["d"]], { a: size, b: size, c: size, d: size }, []);
    expect(input.nodes.find((node) => node.id === "d")?.column).toBe(1);
    expect(input.apart).toBe(false);
  });
});

describe("the rows of the map for a room", () => {
  const groups = [["a", "b", "c", "d", "e"], ["f"]];

  test("no rows while the room is not measured", () => {
    expect(rowsFor(groups, {}, 0)).toBeNull();
  });

  test("rows that fit the measured room", () => {
    expect(rowsFor(groups, {}, 1500)).toEqual([["a", "b", "c", "d", "e"], ["f"]]);
    expect(rowsFor(groups, {}, 790)).toEqual([["a", "b", "c"], ["d", "e"], ["f"]]);
  });
});
