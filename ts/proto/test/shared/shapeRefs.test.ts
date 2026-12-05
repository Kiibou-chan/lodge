import { describe, expect, test } from "bun:test";
import type { ShapeFile } from "../../shared/planCalls.ts";
import { resolverOf, typeOf } from "../../shared/shapeRefs.ts";

const file = (path: string, name: string): ShapeFile => ({
  path,
  state: "new",
  things: [{ name, text: "Describe the seeds." }],
});

describe("shape references", () => {
  test("an ambiguous bare name needs a file, and unknown names are refused", () => {
    const resolve = resolverOf(
      [file("src/seeds.ts", "listSeeds(): Seed[]"), file("src/archive.ts", "listSeeds()")],
      [],
      [],
    );
    expect(resolve("listSeeds")).toHaveProperty("refused");
    expect(resolve("missing")).toHaveProperty("refused");
    expect(resolve("src/seeds.ts:listSeeds")).toMatchObject({
      target: { side: "own", path: "src/seeds.ts", name: "listSeeds(): Seed[]" },
    });
  });

  test("field types distinguish a list from an ID reference and plain text", () => {
    const resolve = resolverOf([file("src/seeds.ts", "Seed")], [], []);
    expect(typeOf("list of Seed, or none", resolve)).toMatchObject({ how: "list", ref: "Seed" });
    expect(typeOf("id of Seed", resolve)).toMatchObject({ how: "id", ref: "Seed" });
    expect(typeOf("number", resolve)).toBeNull();
  });
});
