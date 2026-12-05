import { describe, expect, test } from "bun:test";
import type { SignatureKind } from "../../shared/shapeShared.ts";
import type { ThingKind } from "../../shared/shapeTypes.ts";
import type { Found } from "../../web/screens/planpage/checkFound.ts";
import { checkHead, groupFound, opensFor } from "../../web/screens/planpage/groupFound.ts";

const name = (label: string, text: string, by: Found["by"] = "plain"): Found => ({
  about: { kind: "name", path: "src/seeds.ts", name: label },
  text,
  by,
  label,
  href: `#${label}`,
});
const NEEDS = "Another step or plan uses this name, so it needs a signature.";

describe("findings of one text are one line", () => {
  test("a finding of one stays as it is", () => {
    const one = name("sow", NEEDS);
    expect(groupFound([one])).toEqual([{ text: NEEDS, items: [one], by: "plain" }]);
  });

  test("findings of one text are counted, in the plural, with their names", () => {
    const [a, b, c] = [name("sow", NEEDS), name("tidy", "Other."), name("pick", NEEDS)];
    if (!a || !b || !c) throw new Error("fixture");
    expect(groupFound([a, b, c])).toEqual([
      {
        text: "2 names used by another step or plan have no signature.",
        items: [a, c],
        by: "plain",
      },
      { text: "Other.", items: [b], by: "plain" },
    ]);
  });

  test("a text without a plural form is said once, led by the count of findings", () => {
    const [a, b] = [name("sow", "Odd.", "model"), name("pick", "Odd.", "model")];
    if (!a || !b) throw new Error("fixture");
    expect(groupFound([a, b])).toEqual([
      { lead: "2 findings:", text: "Odd.", items: [a, b], by: "model" },
    ]);
  });

  test("a plain and a model's finding of one text stay apart", () => {
    const a = name("sow", "Odd.");
    const b = name("pick", "Odd.", "model");
    expect(groupFound([a, b]).map((group) => group.by)).toEqual(["plain", "model"]);
  });
});

const sign = (
  label: string,
  kind: SignatureKind,
  thing: ThingKind | null,
  detail?: string,
): Found => ({
  about: { kind: "name", path: "src/seeds.ts", name: label },
  text: `${kind} of “${label}”`,
  by: "plain",
  label,
  href: `#${label}`,
  signature: { kind, thing, ...(detail === undefined ? {} : { detail }) },
});
const texts = (found: readonly Found[]) => groupFound(found).map((group) => group.text);

describe("findings about signatures are grouped by what they are", () => {
  test("findings that embed a name in their text are one line", () => {
    const found = [
      sign("sow", "other-plan", "function"),
      sign("pick", "other-plan", "function"),
      sign("tidy", "missing", "function"),
    ];
    expect(groupFound(found).map((group) => group.items.length)).toEqual([2, 1]);
  });

  test("a kind of thing alone is named, in its plural", () => {
    const of = (thing: ThingKind | null, n: number) =>
      texts(Array.from({ length: n }, (_, at) => sign(`f${at}`, "missing", thing)))[0];
    expect(of("function", 13)).toBe(
      "13 functions used by another step or plan have no signature. Add their parameters, result, and failures.",
    );
    expect(of("class", 2)).toBe(
      "2 classes used by another step or plan have no signature. Add their parameters, result, and failures.",
    );
    expect(of("data", 2)).toContain("2 data structures used");
    expect(of("screen", 2)).toContain("2 screens used");
    expect(of("table", 2)).toContain("2 tables used");
    expect(of("test", 2)).toContain("2 tests used");
    expect(of("other", 2)).toContain("2 things used");
    expect(of(null, 2)).toContain("2 names used");
  });

  test("several kinds of thing are named in a count after the names", () => {
    const found = [
      ...Array.from({ length: 10 }, (_, at) => sign(`f${at}`, "missing", "function" as const)),
      ...Array.from({ length: 3 }, (_, at) => sign(`c${at}`, "missing", "class" as const)),
    ];
    expect(texts(found)).toEqual([
      "13 names used by another step or plan (10 functions, 3 classes) have no signature. Add their parameters, result, and failures.",
    ]);
  });

  test("a signature nothing needs, a type, and a name of another plan each have a plural", () => {
    const two = (kind: SignatureKind, thing: ThingKind | null = "function") =>
      texts([sign("a", kind, thing), sign("b", kind, thing)])[0];
    expect(two("unneeded")).toBe(
      "2 functions that no other step or plan uses have a signature they do not need: remove the signatures.",
    );
    expect(two("type-twice")).toBe(
      "2 signatures use a type name that belongs to more than one thing: write each as path:name.",
    );
    expect(two("type-none")).toBe(
      "2 signatures use a type that is no name of this shape, of another plan's shape, or outside the code: fix the spelling, or add it to outside.",
    );
    expect(two("other-plan")).toBe(
      "2 functions of other plans' shapes have no signature yet: ask for them in those plans.",
    );
  });

  test("one finding of a kind keeps its own text", () => {
    const one = sign("sow", "missing", "function");
    expect(texts([one])).toEqual([one.text]);
  });
});

describe("the head and the fold of the plan check", () => {
  test("the head counts findings, not lines", () => {
    const found = Array.from({ length: 13 }, (_, at) => sign(`f${at}`, "missing", "function"));
    expect(checkHead([...found, name("x", "Other.")])).toBe("The plan check finds 14 things");
    expect(checkHead([name("x", "Other.")])).toBe("The plan check finds 1 thing");
  });

  test("it is open up to three lines and folded above", () => {
    const line = (at: number) => name(`n${at}`, `Text ${at}.`);
    expect(opensFor(groupFound([line(1), line(2), line(3)]))).toBe(true);
    expect(opensFor(groupFound([line(1), line(2), line(3), line(4)]))).toBe(false);
    const many = Array.from({ length: 30 }, (_, at) => sign(`f${at}`, "missing", "function"));
    expect(opensFor(groupFound(many))).toBe(true);
  });
});
