import { expect, test } from "bun:test";
import { changedRun, person, type RunEvent, taskFlags } from "#app";
import { FixedClock } from "./fakes.ts";
import { at, StepWorld } from "./step-world.ts";
import { MemoryTasks } from "./task-fakes.ts";

async function world() {
  const tasks = new MemoryTasks();
  for (const id of ["k-000001", "k-000002"])
    await tasks.change("work", person("ada"), {
      change: "created",
      id,
      title: "Build",
      text: "",
      kind: "task",
      parent: null,
      assignee: null,
      step: "",
      builtFrom: null,
    });
  const clock = new FixedClock();
  const step = new StepWorld();
  step.positions.set("k-000001", {
    ...at("k-000001", "review"),
    entries: { build: 4, fix: 3, review: 3 },
  });
  const started = "2026-10-29T08:00:00+01:00";
  const live = changedRun(
    undefined,
    { change: "started", id: "r-000001", task: "k-000001", agent: "builder", token: "t1" },
    started,
    "ada",
  );
  const runs = [live, { ...live, id: "r-ended", ended: { at: started, by: "ada" } }];
  const events: RunEvent[] = [];
  const workflow = step.deps().workflow;
  const deps = {
    tasks,
    clock,
    workflow,
    runs: { runs: async () => runs, history: async () => events },
  };
  return { deps, step, events, clock };
}
test("a_third_fix_round_and_a_live_silent_run_are_flagged", async () => {
  const { deps } = await world();
  expect(await taskFlags(deps, "work", "k-000001")).toEqual([
    {
      task: "k-000001",
      flags: [
        { kind: "fix-round", step: "fix", round: 3 },
        { kind: "silent", run: "r-000001", since: "2026-10-29T08:00:00+01:00" },
      ],
    },
  ]);
  expect((await taskFlags(deps, "work")).map((r) => r.task)).toEqual(["k-000001", "k-000002"]);
});
test("any_recent_report_prevents_silence_and_settings_are_read_each_time", async () => {
  const { deps, events } = await world();
  events.push({
    seq: 1,
    at: "2026-10-29T09:15:00+01:00",
    run: "r-000001",
    change: "steps",
    step: null,
    entry: null,
    usage: null,
    claudeSession: null,
  });
  expect((await taskFlags(deps, "work", "k-000001"))[0]?.flags).toEqual([
    { kind: "fix-round", step: "fix", round: 3 },
  ]);
  if (!deps.workflow) throw new Error("workflow missing");
  deps.workflow.settings.of = async () => ({
    repository: null,
    remote: "origin",
    base: "main",
    silentAfter: 10,
    seq: 1,
  });
  expect((await taskFlags(deps, "work", "k-000001"))[0]?.flags).toContainEqual({
    kind: "silent",
    run: "r-000001",
    since: "2026-10-29T09:15:00+01:00",
  });
});
test("unadopted_tasks_still_show_silence_and_missing_tasks_are_refused", async () => {
  const { deps } = await world();
  expect(
    (await taskFlags({ ...deps, workflow: null }, "work", "k-000001"))[0]?.flags.map((f) => f.kind),
  ).toEqual(["silent"]);
  await expect(taskFlags(deps, "work", "k-absent")).rejects.toThrow("no task named k-absent");
});
