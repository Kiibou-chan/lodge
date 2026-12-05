import { describe, expect, test } from "bun:test";
import type { Found } from "../../web/screens/planpage/checkFound.ts";
import { groupFound } from "../../web/screens/planpage/groupFound.ts";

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

  test("a text without a plural form is counted as it stands", () => {
    const [a, b] = [name("sow", "Odd."), name("pick", "Odd.")];
    if (!a || !b) throw new Error("fixture");
    expect(groupFound([a, b])[0]?.text).toBe("Odd. (2 times)");
  });

  test("a plain and a model's finding of one text stay apart", () => {
    const a = name("sow", "Odd.");
    const b = name("pick", "Odd.", "model");
    expect(groupFound([a, b]).map((group) => group.by)).toEqual(["plain", "model"]);
  });
});
