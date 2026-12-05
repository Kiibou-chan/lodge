import { describe, expect, test } from "bun:test";
import {
  CARD_MIN,
  cardWidth,
  columnsFor,
  placeCards,
} from "../../web/screens/planpage/stepGrid.ts";

describe("the width of a card and the columns of the map", () => {
  test("a card is a third of the section at most and 220 pixels at least", () => {
    expect(cardWidth(1200)).toBeLessThanOrEqual(1200 / 3);
    expect(cardWidth(1200)).toBeGreaterThan(CARD_MIN);
    expect(cardWidth(600)).toBe(CARD_MIN);
  });

  test("the columns are as many as fit, three at most", () => {
    expect(columnsFor(1200)).toBe(3);
    expect(columnsFor(600)).toBe(2);
    expect(columnsFor(340)).toBe(1);
    expect(columnsFor(0)).toBe(1);
  });
});

const rows = [
  ["s1", "s2"],
  ["s3", "s8"],
  ["s4", "s5", "s6"],
  ["s7", "s9"],
];
const first = new Map([
  ["s3", "s1"],
  ["s8", "s2"],
  ["s4", "s3"],
  ["s5", "s3"],
  ["s6", "s3"],
  ["s7", "s4"],
  ["s9", "s4"],
]);
const at = (placed: ReadonlyMap<string, { row: number; column: number }>) =>
  [...placed].map(([id, spot]) => `${id}:${spot.row},${spot.column}`);

describe("the cards in their rows and columns", () => {
  test("a step sits under the step it needs where the column is free, in number order", () => {
    expect(at(placeCards(rows, first, 3))).toEqual([
      "s1:0,0",
      "s2:0,1",
      "s3:1,0",
      "s8:1,1",
      "s4:2,0",
      "s5:2,1",
      "s6:2,2",
      "s7:3,0",
      "s9:3,1",
    ]);
  });

  test("a row with more steps than columns goes on in a further row", () => {
    const placed = placeCards([["a", "b", "c"], ["d"]], new Map([["d", "c"]]), 2);
    expect(at(placed)).toEqual(["a:0,0", "b:0,1", "c:1,0", "d:2,0"]);
  });

  test("one column puts every step in row order, one under the other", () => {
    expect(at(placeCards(rows, first, 1)).map((spot) => spot.split(":")[1]?.split(",")[1])).toEqual(
      Array(9).fill("0"),
    );
    expect([...placeCards(rows, first, 1).values()].map((spot) => spot.row)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8,
    ]);
  });
});
