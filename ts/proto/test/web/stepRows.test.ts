import { describe, expect, test } from "bun:test";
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
const planOf = (steps: readonly Step[]) => ({ of: "p", needs: [], steps }) as unknown as Plan;

// Nine steps: 3 fans out to 4, 5, and 6; 7 and 9 join them; 8 hangs on 2.
const nine = planOf([
  step("s1", []),
  step("s2", []),
  step("s3", ["s1"]),
  step("s4", ["s3"]),
  step("s5", ["s3"]),
  step("s6", ["s3"]),
  step("s7", ["s4", "s5"]),
  step("s8", ["s2"]),
  step("s9", ["s3", "s4", "s6"]),
]);

describe("the rows of the step map", () => {
  test("a step stands in the row after the last row of a step it needs", () => {
    const rows = lanesOf(planning, nine).rows.map((row) => row.map((card) => card.number));
    expect(rows).toEqual([
      [1, 2],
      [3, 8],
      [4, 5, 6],
      [7, 9],
    ]);
  });

  test("steps that need nothing stand in the first row, and a row is in number order", () => {
    const plan = planOf([step("a", []), step("b", ["c"]), step("c", []), step("d", [])]);
    expect(lanesOf(planning, plan).rows.map((row) => row.map((card) => card.number))).toEqual([
      [1, 3, 4],
      [2],
    ]);
  });

  test("a need on a step of another plan does not move a step down", () => {
    const plan = planOf([step("a", ["elsewhere"]), step("b", ["a"])]);
    expect(lanesOf(planning, plan).rows.map((row) => row.map((card) => card.number))).toEqual([
      [1],
      [2],
    ]);
  });
});

describe("the lines of the step map", () => {
  test("a need that the step's other needs already imply draws no line", () => {
    const plan = planOf([step("s3", []), step("s4", ["s3"]), step("s9", ["s3", "s4"])]);
    expect(lanesOf(planning, plan).ties.map((tie) => `${tie.from}>${tie.to}`)).toEqual([
      "s3>s4",
      "s4>s9",
    ]);
  });

  test("an implied need is found through several steps, and the others are kept", () => {
    const lines = lanesOf(planning, nine).ties.map((tie) => `${tie.from}>${tie.to}`);
    expect(lines).toEqual([
      "s1>s3",
      "s3>s4",
      "s3>s5",
      "s3>s6",
      "s4>s7",
      "s5>s7",
      "s2>s8",
      "s4>s9",
      "s6>s9",
    ]);
  });

  test("a ring of needs does not loop", () => {
    const plan = planOf([step("a", ["b"]), step("b", ["a"])]);
    expect(() => lanesOf(planning, plan)).not.toThrow();
  });
});
