import { expect, test } from "bun:test";
import { person, type RunEvent, taskUsage } from "#app";
import { MemoryTasks } from "./task-fakes.ts";

const counts = (input: number) => ({ input, output: 0, cacheRead: 0, cacheWrite: 0 });
async function world(events: readonly RunEvent[]) {
  const tasks = new MemoryTasks();
  await tasks.change("work", person("ada"), {
    change: "created",
    id: "k-000001",
    title: "Build",
    text: "",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
  });
  return { tasks, runs: { history: async () => events } };
}
function report(
  seq: number,
  step: string | null,
  input: number | null,
  run = "r-000001",
  claudeSession: string | null = "c1",
): RunEvent {
  return {
    seq,
    at: "2026-10-29T09:30:00+01:00",
    run,
    change: "usage",
    step,
    entry: step === null ? null : 1,
    claudeSession,
    usage: input === null ? "unknown" : { model: counts(input) },
  };
}
test("a_runs_usage_splits_across_two_steps_by_stamp", async () => {
  const deps = await world([report(1, "build", 10), report(2, "review", 25)]);
  expect(await taskUsage(deps, "work", "k-000001")).toEqual([
    { step: "build", entry: 1, counts: counts(10), unknownReports: 0, unstamped: 0 },
    { step: "review", entry: 1, counts: counts(15), unknownReports: 0, unstamped: 0 },
  ]);
});
test("series_resets_models_unknown_and_unstamped_reports_keep_their_meaning", async () => {
  const deps = await world([
    report(1, null, 5),
    report(2, "build", 10),
    report(3, "build", null),
    report(4, "build", 3),
    report(5, "build", 7, "r-000002"),
    report(6, "build", 4, "r-000001", null),
    { ...report(7, "build", 0), claudeSession: "c2", usage: { one: counts(2), two: counts(3) } },
  ]);
  expect(await taskUsage(deps, "work", "k-000001")).toEqual([
    { step: "build", entry: 1, counts: counts(24), unknownReports: 1, unstamped: 1 },
  ]);
});
test("a_missing_task_is_refused_and_a_legacy_task_credits_no_step", async () => {
  const deps = await world([report(1, null, 8), report(2, null, null)]);
  expect(await taskUsage(deps, "work", "k-000001")).toEqual([
    { step: "", entry: 0, counts: counts(0), unknownReports: 0, unstamped: 2 },
  ]);
  await expect(taskUsage(deps, "work", "k-absent")).rejects.toThrow("no task named k-absent");
});
test("a_task_with_no_usage_reports_has_no_totals", async () => {
  expect(await taskUsage(await world([]), "work", "k-000001")).toEqual([]);
});
