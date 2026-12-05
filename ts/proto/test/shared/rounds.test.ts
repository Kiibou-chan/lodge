import { describe, expect, test } from "bun:test";
import { lastBuilt, lineChanges } from "../../shared/rounds.ts";

describe("rounds", () => {
  test("contract lines can stay, replace a numbered line, or be removed", () => {
    const line = (text: string) => ({ text, from: [] });
    const removed = line("Show a photo.");
    const old = [line("List seeds."), line("Sort by colour."), removed];
    const current = [
      line("List seeds."),
      { ...line("Sort by season."), was: 2 },
      line("List bulbs."),
    ];
    expect(lineChanges(old, current)).toEqual({
      lines: [
        { kind: "unchanged", before: null },
        { kind: "changed", before: "Sort by colour." },
        { kind: "new", before: null },
      ],
      removed: [removed],
    });
  });

  test("the last completion includes the author's acceptance", () => {
    expect(
      lastBuilt([
        { kind: "built", at: "2026-01-01" },
        { kind: "accepted", at: "2026-01-02" },
        { kind: "failed", at: "2026-01-03" },
      ]),
    ).toBe("2026-01-02");
  });
});
