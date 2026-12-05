import { describe, expect, test } from "bun:test";
import type { ShapeFile } from "../../shared/planCalls.ts";
import { shapeChanges } from "../../shared/shapeChanges.ts";

describe("shape changes", () => {
  test("added, changed, and removed things are tracked by file and name", () => {
    const file = (things: ShapeFile["things"]): ShapeFile => ({
      path: "src/shelf.ts",
      state: "new",
      things,
    });
    const list = { name: "listSeeds", text: "List the seeds." };
    const before = [file([list, { name: "sortSeeds", text: "Sort the seeds." }])];
    expect(shapeChanges(before, before)).toBeNull();
    expect(
      shapeChanges(before, [
        file([
          { ...list, text: "List the seeds by season." },
          { name: "listBulbs", text: "List the bulbs." },
        ]),
      ]),
    ).toEqual({
      added: new Set(["src/shelf.ts:listBulbs"]),
      changed: new Set(["src/shelf.ts:listSeeds"]),
      removed: [{ path: "src/shelf.ts", name: "sortSeeds" }],
    });
  });
});
