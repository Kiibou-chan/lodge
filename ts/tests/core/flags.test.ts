import { expect, test } from "bun:test";
import { flagsOf, type StepPosition } from "#core";

const now = "2026-11-28T12:00:00+00:00";
function position(entries: Readonly<Record<string, number>>, step = "review"): StepPosition {
  return {
    task: "t-1",
    kind: "task",
    step,
    entry: entries[step] ?? 1,
    entries,
    since: "2026-11-28T09:00:00+00:00",
  };
}

test("a_third_entry_into_a_fix_step_is_flagged", () => {
  const fix = new Set(["fix"]);
  expect(flagsOf(position({ build: 1, review: 2, fix: 2 }), fix, [], now, 30)).toEqual([]);
  expect(flagsOf(position({ build: 1, review: 3, fix: 3 }), fix, [], now, 30)).toEqual([
    { kind: "fix-round", step: "fix", round: 3 },
  ]);
  expect(flagsOf(position({ review: 4 }), fix, [], now, 30)).toEqual([]);
});
test("a_run_quiet_longer_than_the_silent_time_is_flagged", () => {
  const runs = [
    { run: "r-1", last: "2026-11-28T11:30:00+00:00" },
    { run: "r-2", last: "2026-11-28T11:29:59+00:00" },
    { run: "r-3", last: "2026-11-28T11:59:00+00:00" },
  ];
  expect(flagsOf(position({ review: 1 }), new Set(), runs, now, 30)).toEqual([
    { kind: "silent", run: "r-2", since: "2026-11-28T11:29:59+00:00" },
  ]);
  expect(flagsOf(position({ review: 1 }), new Set(), runs, now, 1).map((f) => f.kind)).toEqual([
    "silent",
    "silent",
  ]);
});
test("a_run_whose_last_sign_does_not_read_as_a_time_is_flagged_silent", () => {
  expect(
    flagsOf(position({ review: 1 }), new Set(), [{ run: "r-1", last: "never" }], now, 30),
  ).toEqual([{ kind: "silent", run: "r-1", since: "never" }]);
});
