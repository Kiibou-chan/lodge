import { describe, expect, test } from "bun:test";
import {
  earlierPointsOf,
  earlierTestsOf,
  testerOf,
  writtenIn,
} from "../../server/builds/checks/context.ts";
import type { BuildEntry } from "../../shared/build.ts";
import { at, checkpoint } from "./fixtures.ts";

describe("checkpoint history", () => {
  test("finds checkpoints from earlier runs of the step and tests from other steps", () => {
    const point = checkpoint("", ["sort-cases.ts"]).point;
    const inRun = (run: string, step: string, check: typeof point) => [
      { run, at, kind: "began" as const, model: "fixture", step },
      { ...check, run },
    ];
    const all = [
      ...inRun("old", "sort", point),
      ...inRun("current", "sort", point),
      ...inRun("other", "label", { ...point, files: ["label.test.ts"] }),
    ];
    expect(earlierPointsOf(all, "sort", "current")).toMatchObject([{ ...point, run: "old" }]);
    expect(earlierTestsOf(all, "sort")).toEqual(["label.test.ts"]);
  });

  test("counts written and checkpoint files once and recognises explicitly named tests", () => {
    const point = checkpoint("", ["sort-cases.ts"]).point;
    const entries: BuildEntry[] = [
      { at, kind: "read", path: "notes.txt" },
      { at, kind: "write", path: "sort-cases.ts" },
      { at, kind: "write", path: "seeds.ts" },
      point,
    ];
    expect(writtenIn(entries)).toEqual(["sort-cases.ts", "seeds.ts"]);
    const isTest = testerOf(entries);
    expect(["sort-cases.ts", "tests/labels.ts", "seeds.ts"].map(isTest)).toEqual([
      true,
      true,
      false,
    ]);
  });
});
