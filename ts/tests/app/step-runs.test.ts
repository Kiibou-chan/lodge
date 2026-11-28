import { expect, test } from "bun:test";
import { agent, type LaunchAnswer, runPlace } from "#app";
import type { Task } from "#core";
import { ADA, dispatchWorld, ROOT, request } from "./dispatch-world.ts";
import { LAPTOP, task } from "./start-world.ts";
import { at, StepWorld } from "./step-world.ts";

const BRANCH = "lodge/k-r00t00";
async function stepWorld(position = at(ROOT, "build")) {
  const s = new StepWorld();
  s.positions.set(ROOT, position);
  s.tips.set(BRANCH, "abc1234");
  const w = await dispatchWorld(s.deps());
  w.tasks[0] = { ...task(ROOT, null), branch: BRANCH };
  return { s, w };
}
const forStep = (step: string, kind: "claude-code" | "cloud" = "claude-code") => ({
  ...request(ROOT, kind),
  step,
});
function sessionOf(answer: LaunchAnswer): string {
  if (answer.kind !== "started") throw new Error(`not started: ${JSON.stringify(answer)}`);
  return answer.session;
}
test("a_run_launched_for_review_has_the_reviewer_role", async () => {
  const { s, w } = await stepWorld();
  const session = sessionOf(await w.dispatch.launch(ADA, forStep("review")));
  expect(await runPlace(w.runs, "work", session)).toEqual({
    role: "reviewer",
    step: "review",
    entry: 1,
    tip: "abc1234",
  });
  const start = {
    project: "work",
    actor: ADA,
    task: w.tasks[0] as Task,
    step: "review",
    depth: 0,
    live: 0,
  };
  expect(s.asked).toEqual([start]);
  expect(s.started).toEqual([{ start, run: session }]);
});
test("a_plain_launch_has_no_role", async () => {
  const { s, w } = await stepWorld(at(ROOT, "build", 2));
  const session = sessionOf(await w.dispatch.launch(ADA, request(ROOT, "claude-code")));
  expect(await runPlace(w.runs, "work", session)).toEqual({
    role: null,
    step: null,
    entry: null,
    tip: null,
  });
  const run = (await w.runs.runs("work")).find((r) => r.id === session);
  expect(run?.stamp).toEqual({ step: "build", entry: 2 });
  expect(s.asked).toEqual([]);
  expect(s.started).toEqual([]);
});
test("a_step_launch_on_cloud_refuses_a_runner_kind", async () => {
  const { s, w } = await stepWorld();
  s.change("review", { runsOn: "cloud" });
  expect(await w.dispatch.launch(ADA, forStep("review"))).toEqual({
    kind: "refused",
    why: "step review runs in the cloud; launch it as cloud",
  });
  expect(w.hub.starts).toEqual([]);
  const session = sessionOf(await w.dispatch.launch(ADA, forStep("review", "cloud")));
  expect((await runPlace(w.runs, "work", session))?.role).toBe("reviewer");
});
test("a_held_step_start_keeps_its_step", async () => {
  const { s, w } = await stepWorld();
  w.hub.machines = [];
  const waiting = await w.dispatch.launch(ADA, forStep("review"));
  if (waiting.kind !== "waiting") throw new Error("the start did not wait");
  expect(await w.items.open("work")).toMatchObject([
    { id: waiting.item, step: "review", role: "reviewer", reason: "no-runner" },
  ]);
  w.hub.machines = [LAPTOP];
  const session = sessionOf(await w.dispatch.acceptStart(ADA, "work", waiting.item, 0));
  expect((await runPlace(w.runs, "work", session))?.role).toBe("reviewer");
  expect(s.asked.map((a) => a.step)).toEqual(["review", "review"]);
  expect(s.started.map((x) => x.run)).toEqual([session]);
});
test("usage_reported_after_a_move_keeps_the_runs_step", async () => {
  const { s, w } = await stepWorld();
  const session = sessionOf(await w.dispatch.launch(ADA, forStep("review")));
  s.positions.set(ROOT, { ...at(ROOT, "fix"), entries: { build: 1, review: 1, fix: 1 } });
  await w.runs.change("work", agent(null, { id: session, task: ROOT }), {
    change: "usage",
    id: session,
    claudeSession: "c-1",
    usage: { opus: { input: 1, output: 2, cacheRead: 0, cacheWrite: 0 } },
  });
  expect(w.runs.changes.at(-1)?.change).toMatchObject({
    change: "usage",
    step: "review",
    entry: 1,
  });
});
test("a_refused_start_writes_nothing", async () => {
  const { s, w } = await stepWorld();
  s.refusals = ["ada's rules refuse it", "and a second reason"];
  const before = w.runs.changes.length;
  expect(await w.dispatch.launch(ADA, forStep("review"))).toEqual({
    kind: "refused",
    why: "ada's rules refuse it; and a second reason",
  });
  expect(w.runs.changes).toHaveLength(before);
  expect(w.items.items).toEqual([]);
  expect(w.hub.starts).toEqual([]);
  expect(w.messages).toEqual([]);
  expect(s.started).toEqual([]);
});
test("a_step_runs_own_launch_asks_as_its_role", async () => {
  const { s, w } = await stepWorld();
  const session = sessionOf(await w.dispatch.launch(ADA, forStep("review")));
  const own = agent(null, { id: session, task: ROOT });
  await w.dispatch.launch(own, { ...forStep("build"), seen: null });
  expect(s.asked[1]).toMatchObject({
    actor: agent("reviewer", { id: session, task: ROOT }),
    step: "build",
    depth: 1,
    live: 1,
  });
});
