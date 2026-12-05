import { describe, expect, test } from "bun:test";
import { againstPlan, markCounts } from "../../shared/buildPlanned.ts";

describe("builds against the shape", () => {
  test("written files mark new and existing names while untouched files keep their mark", () => {
    const result = againstPlan(
      [
        { name: "Seed", path: "src/seed.ts" },
        { name: "listSeeds", path: "src/seed.ts", state: "exists" },
        { name: "sortSeeds", path: "src/sort.ts" },
      ],
      [{ kind: "write", path: "src/seed.ts", at: "2026-01-01" }],
    );
    expect(result.marks).toEqual(
      new Map([
        ["src/seed.ts:Seed", "written"],
        ["src/seed.ts:listSeeds", "changed"],
        ["src/sort.ts:sortSeeds", "untouched"],
      ]),
    );
    expect(markCounts(result)).toEqual({ written: 1, changed: 1, untouched: 1, unplanned: 0 });
  });
});
