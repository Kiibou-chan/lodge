import { expect, test } from "bun:test";
import type { Plan, Planning, Step } from "../../shared/plans.ts";
import { lanesOf } from "../../web/screens/planpage/lanes.ts";

const step = (id: string, on: readonly string[]) =>
  ({
    id,
    name: id,
    needs: on.map((each) => ({ on: each, of: "built" })),
    lines: [],
  }) as unknown as Step;
const planning = {
  plans: [],
  names: new Map(),
  holds: () => ({ plan: [], shape: [], build: [] }),
} as unknown as Planning;

test("the steps of a level stand in number order, whatever they need", () => {
  const plan = {
    of: "p",
    needs: [],
    steps: [
      step("s1", []),
      step("s2", []),
      step("s3", []),
      step("s4", ["s3"]),
      step("s5", ["s1"]),
      step("s6", ["s2"]),
    ],
  } as unknown as Plan;
  expect(lanesOf(planning, plan).levels.map((level) => level.map((card) => card.number))).toEqual([
    [1, 2, 3],
    [4, 5, 6],
  ]);
});
