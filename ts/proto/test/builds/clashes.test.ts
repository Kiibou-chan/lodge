import { describe, expect, test } from "bun:test";
import { clashesIn } from "../../server/builds/clashes.ts";

describe("clashes between checks", () => {
  test("pairs a judge's request about an earlier test with the check that protects it", () => {
    const judged = {
      kind: "finding",
      check: "earlier-work",
      id: "f1",
      text: "Extend tests/sort.test.ts.",
      answer: null,
      about: null,
    } as const;
    expect(clashesIn([judged], ["tests/sort.test.ts"])).toMatchObject([
      { judged, plain: { check: "earlier-test-files" } },
    ]);
    expect(clashesIn([judged], ["tests/labels.test.ts"])).toEqual([]);
  });
});
