import { describe, expect, test } from "bun:test";
import { type RunNote, sumOf } from "../../shared/runCosts.ts";

describe("run costs", () => {
  test("unknown amounts stay unknown until a measured amount appears", () => {
    const run: RunNote = {
      id: "seed-list",
      kind: "planning",
      at: "2026-01-01",
      plan: "shelf",
      step: null,
      build: null,
      about: null,
      model: null,
      effort: null,
      dollars: null,
      tokens: null,
    };
    expect(sumOf([run])).toEqual({ dollars: null, tokens: null, runs: 1 });
    expect(
      sumOf([
        run,
        { ...run, id: "seed-sort", tokens: 30, dollars: 0 },
        {
          ...run,
          id: "seed-labels",
          tokens: 12,
        },
      ]),
    ).toEqual({ dollars: 0, tokens: 42, runs: 3 });
  });
});
