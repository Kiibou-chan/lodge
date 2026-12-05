import { describe, expect, test } from "bun:test";
import { inRows } from "../../web/screens/planpage/useLaneLayout.ts";

describe("a level of steps in rows that fit across", () => {
  test("a level that fits stays one row", () => {
    expect(inRows(["a", "b", "c"], 3)).toEqual([["a", "b", "c"]]);
  });

  test("a level that is too wide goes on in equal rows, in order", () => {
    expect(inRows(["a", "b", "c", "d", "e"], 3)).toEqual([
      ["a", "b", "c"],
      ["d", "e"],
    ]);
    expect(inRows(["a", "b", "c", "d", "e", "f", "g"], 6)).toEqual([
      ["a", "b", "c", "d"],
      ["e", "f", "g"],
    ]);
  });

  test("a room for none still holds one at a time", () => {
    expect(inRows(["a", "b"], 0)).toEqual([["a"], ["b"]]);
    expect(inRows([], 3)).toEqual([]);
  });
});
