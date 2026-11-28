import { expect, test } from "bun:test";
import { type TokenCounts, type UsageDelta, usageTotals } from "#core";

function counts(input: number, output = 0, cacheRead = 0, cacheWrite = 0): TokenCounts {
  return { input, output, cacheRead, cacheWrite };
}
function report(
  seq: number,
  total: TokenCounts | null,
  step: string | null = "build",
  entry: number | null = 1,
  run = "r-1",
  claudeSession = "c-1",
): UsageDelta {
  return { run, claudeSession, seq, step, entry, total };
}
const start = { step: "build", entry: 1 };

test("a_counter_drop_starts_a_fresh_total", () => {
  const totals = usageTotals(
    [report(1, counts(100, 10)), report(2, counts(150, 5)), report(3, counts(170, 25))],
    start,
  );
  expect(totals).toEqual([
    { step: "build", entry: 1, counts: counts(270, 35), unknownReports: 0, unstamped: 0 },
  ]);
});
test("a_runs_usage_splits_across_steps_by_its_stamps", () => {
  const totals = usageTotals(
    [
      report(1, counts(100)),
      report(3, counts(160), "review", 1),
      report(2, counts(130)),
      report(4, counts(200), "fix", 1),
    ],
    start,
  );
  expect(totals.map((t) => [t.step, t.entry, t.counts.input])).toEqual([
    ["build", 1, 130],
    ["review", 1, 30],
    ["fix", 1, 40],
  ]);
});
test("each_claude_session_is_its_own_series", () => {
  const totals = usageTotals(
    [
      report(1, counts(100), "build", 1, "r-1", "c-1"),
      report(2, counts(40), "build", 1, "r-1", "c-2"),
      report(3, counts(120), "build", 1, "r-1", "c-1"),
      report(4, counts(50), "build", 1, "r-2", "c-1"),
    ],
    start,
  );
  expect(totals[0]?.counts.input).toBe(210);
});
test("unknown_usage_is_counted_apart_and_never_as_zero", () => {
  const totals = usageTotals(
    [report(1, counts(100)), report(2, null), report(3, counts(130), "review", 1)],
    start,
  );
  expect(totals).toEqual([
    { step: "build", entry: 1, counts: counts(100), unknownReports: 1, unstamped: 0 },
    { step: "review", entry: 1, counts: counts(30), unknownReports: 0, unstamped: 0 },
  ]);
});
test("an_unstamped_report_is_credited_to_no_step_but_keeps_its_series", () => {
  const totals = usageTotals(
    [
      report(1, counts(100), null, null),
      report(2, null, null, null),
      report(3, counts(130), "review", 2),
    ],
    { step: "plan", entry: 1 },
  );
  expect(totals).toEqual([
    { step: "plan", entry: 1, counts: counts(0), unknownReports: 0, unstamped: 2 },
    { step: "review", entry: 2, counts: counts(30), unknownReports: 0, unstamped: 0 },
  ]);
});
test("no_reports_answer_the_start_row_empty", () => {
  expect(usageTotals([], start)).toEqual([
    { step: "build", entry: 1, counts: counts(0), unknownReports: 0, unstamped: 0 },
  ]);
});
test("the_same_step_entered_twice_is_two_rows", () => {
  const totals = usageTotals(
    [report(1, counts(10), "fix", 1), report(2, counts(25), "fix", 2)],
    start,
  );
  expect(totals.map((t) => [t.step, t.entry, t.counts.input])).toEqual([
    ["build", 1, 0],
    ["fix", 1, 10],
    ["fix", 2, 15],
  ]);
});
