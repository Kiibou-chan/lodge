import { describe, expect, test } from "bun:test";
import { parseType } from "../../shared/shapeTerms.ts";

const ok = (text: string) => {
  const found = parseType(text);
  if (!("term" in found)) throw new Error(found.refused);
  return found.term;
};
const refused = (text: string) => {
  const found = parseType(text);
  if (!("refused" in found)) throw new Error(`${text} parsed`);
  return found.refused;
};

describe("type terms", () => {
  test("the plain words parse into terms", () => {
    expect(ok("text")).toEqual({ is: "text" });
    expect(ok("number")).toEqual({ is: "number" });
    expect(ok("yes or no")).toEqual({ is: "flag" });
    expect(ok("date")).toEqual({ is: "date" });
    expect(ok("Seed")).toEqual({ is: "named", name: "Seed" });
    expect(ok("list of Seed")).toEqual({ is: "list", of: { is: "named", name: "Seed" } });
    expect(ok("map of text to list of number")).toEqual({
      is: "map",
      key: { is: "text" },
      value: { is: "list", of: { is: "number" } },
    });
    expect(ok("id of Seed")).toEqual({ is: "id", of: "Seed" });
    expect(ok("date, or none")).toEqual({ is: "maybe", of: { is: "date" } });
    expect(ok("list of Seed, or none")).toEqual({
      is: "maybe",
      of: { is: "list", of: { is: "named", name: "Seed" } },
    });
  });

  test("the words of other languages for the same types read as those types", () => {
    expect(ok("string")).toEqual({ is: "text" });
    expect(ok("int")).toEqual({ is: "number" });
    expect(ok("float")).toEqual({ is: "number" });
    expect(ok("boolean")).toEqual({ is: "flag" });
    expect(ok("list of string")).toEqual({ is: "list", of: { is: "text" } });
  });

  test("a path-qualified name is a named type", () => {
    expect(ok("src/seeds.ts:Seed")).toEqual({ is: "named", name: "src/seeds.ts:Seed" });
  });

  test("the refusal names the bad part", () => {
    expect(refused("")).toContain("empty");
    expect(refused("list of")).toContain("“list of”");
    expect(refused("map of text")).toContain("“map of text”");
    expect(refused("map of text to")).toContain("“to”");
    expect(refused("seed list")).toContain("“seed list”");
    expect(refused("Seed or none")).toContain("“Seed, or none”");
    expect(refused("id of list of Seed")).toContain("“list of Seed”");
    expect(refused("list of Seed, or none, or none")).toContain("or none");
    expect(refused("Seed,")).toContain("“Seed,”");
  });
});
