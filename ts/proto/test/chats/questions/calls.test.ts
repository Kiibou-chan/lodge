import { describe, expect, test } from "bun:test";
import { waysIn } from "../../../server/questions/calls.ts";

describe("written alternatives", () => {
  test("keeps each way with its reason and trims both", () => {
    const ways = [{ text: " Use blue labels ", why: " They are easy to see " }];
    expect(waysIn({ ways }, "ways", "decision")).toEqual([
      { text: "Use blue labels", why: "They are easy to see" },
    ]);
  });

  test("refuses an alternative without a reason", () => {
    expect(() =>
      waysIn({ ways: [{ text: "Use blue labels", why: " " }] }, "ways", "decision"),
    ).toThrow('needs "why" as text');
  });
});
