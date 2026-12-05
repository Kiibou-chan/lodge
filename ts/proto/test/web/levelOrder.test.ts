import { describe, expect, test } from "bun:test";
import { orderLevels } from "../../web/screens/planpage/levelOrder.ts";

interface Card {
  readonly id: string;
  readonly number: number;
  readonly needs: readonly string[];
}
const card = (number: number, needs: readonly number[] = []): Card => ({
  id: `s${number}`,
  number,
  needs: needs.map((need) => `s${need}`),
});
const order = (levels: readonly (readonly Card[])[]) =>
  orderLevels(
    levels,
    (each) => each.id,
    (each) => each.needs,
    (each) => each.number,
  ).map((level) => level.map((each) => each.number));

describe("the order of the steps within a level", () => {
  test("the first level and steps needing the same things keep their number order", () => {
    expect(
      order([
        [card(3), card(1), card(2)],
        [card(5, [1]), card(4, [1])],
      ]),
    ).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
  });

  test("a step stands under the mean position of what it needs", () => {
    const first = [card(1), card(2), card(3)];
    expect(order([first, [card(4, [3]), card(5, [1]), card(6, [2])]])).toEqual([
      [1, 2, 3],
      [5, 6, 4],
    ]);
  });

  test("a step needing from several levels counts them all", () => {
    expect(
      order([
        [card(1), card(2)],
        [card(3, [2]), card(4, [1])],
        [card(5, [4, 1]), card(6, [3])],
      ]),
    ).toEqual([
      [1, 2],
      [4, 3],
      [5, 6],
    ]);
  });
});
