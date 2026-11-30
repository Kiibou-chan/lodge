import { expect, test } from "bun:test";
import { agent, type LaunchAnswer, runPlace, SESSION_STEP_RUNS_OFF } from "#app";
import type { Task } from "#core";
import { ADA, CHILD, dispatchWorld, OTHER, ROOT, request } from "./dispatch-world.ts";
import { LAPTOP, task } from "./start-world.ts";
import { at, StepWorld } from "./step-world.ts";

const BRANCH = "lodge/k-r00t00";
async function stepWorld(s = new StepWorld()) {
  if (!s.positions.has(ROOT)) s.positions.set(ROOT, at(ROOT, "build"));
  s.tips.set(BRANCH, "abc1234");
  const w = await dispatchWorld(s.deps());
  w.tasks[0] = { ...task(ROOT, null), branch: BRANCH };
  return { s, w };
}
const forStep = (on: string, step: string, kind: "claude-code" | "cloud" = "claude-code") => ({
  ...request(on, kind),
  step,
});
const refusal = (why: string) => ({ kind: "refused" as const, why });
function sessionOf(answer: LaunchAnswer): string {
  if (answer.kind !== "started") throw new Error(`not started: ${JSON.stringify(answer)}`);
  return answer.session;
}
async function waiting(w: Awaited<ReturnType<typeof dispatchWorld>>, step: string) {
  w.hub.machines = [];
  const answer = await w.dispatch.launch(ADA, forStep(ROOT, step));
  if (answer.kind !== "waiting") throw new Error("the start did not wait");
  w.hub.machines = [LAPTOP];
  return answer.item;
}

test("a_tip_that_cannot_be_read_is_no_tip_and_loses_no_start", async () => {
  const { s, w } = await stepWorld();
  const item = await waiting(w, "review");
  s.tipFails = true;
  const session = sessionOf(await w.dispatch.acceptStart(ADA, "work", item, 0));
  expect((await runPlace(w.runs, "work", session))?.tip).toBeNull();
  const again = sessionOf(await w.dispatch.launch(ADA, forStep(ROOT, "build")));
  expect((await runPlace(w.runs, "work", again))?.tip).toBeNull();
});
test("a_step_on_a_runner_never_starts_in_the_cloud", async () => {
  const { s, w } = await stepWorld();
  for (const runsOn of ["any-runner", "runner:m-laptop"]) {
    s.change("build", { runsOn });
    expect(await w.dispatch.launch(ADA, forStep(ROOT, "build", "cloud"))).toEqual(
      refusal("step build runs on a runner; launch it as claude-code or codex"),
    );
  }
  expect(w.hub.starts).toEqual([]);
});
test("until_the_moves_slice_a_session_starts_no_step_run_and_a_person_may", async () => {
  const s = new StepWorld();
  const { w } = await stepWorld(s);
  const deps = s.deps();
  const gated = await dispatchWorld({ ...deps, gate: SESSION_STEP_RUNS_OFF });
  gated.tasks[0] = w.tasks[0] as Task;
  const builder = sessionOf(await gated.dispatch.launch(ADA, forStep(ROOT, "build")));
  expect((await runPlace(gated.runs, "work", builder))?.role).toBe("builder");
  const own = agent(null, { id: builder, task: ROOT });
  expect(await gated.dispatch.launch(own, { ...forStep(ROOT, "review"), seen: null })).toEqual(
    refusal("step runs started by sessions are not enabled yet; a person may start one"),
  );
  expect(gated.hub.starts).toHaveLength(1);
});
test("a_run_for_the_next_step_starts_only_when_the_current_step_moves_on_by_next", async () => {
  const { s, w } = await stepWorld();
  s.change("build", { movesOn: { kind: "go" } });
  expect(await w.dispatch.launch(ADA, forStep(ROOT, "review"))).toEqual(
    refusal(`${ROOT} leaves step build by a go; start review once it has moved on`),
  );
  s.change("build", { movesOn: { kind: "findings", above: "minor" } });
  expect(await w.dispatch.launch(ADA, forStep(ROOT, "review"))).toEqual(
    refusal(`${ROOT} leaves step build by its review findings; start review once it has moved on`),
  );
  expect(w.hub.starts).toEqual([]);
});
test("a_session_that_may_not_start_on_a_task_learns_nothing_of_its_step", async () => {
  const { w } = await stepWorld();
  const reviewer = sessionOf(await w.dispatch.launch(ADA, forStep(ROOT, "review")));
  const own = agent(null, { id: reviewer, task: ROOT });
  expect(await w.dispatch.launch(own, { ...forStep(OTHER, "build"), seen: null })).toEqual(
    refusal(
      `session ${reviewer} starts sessions only on ${ROOT} and the tasks it created under it`,
    ),
  );
});
test("the_next_steps_entry_follows_its_past_entries", async () => {
  const s = new StepWorld();
  s.positions.set(ROOT, { ...at(ROOT, "build", 2), entries: { build: 2, review: 1 } });
  const { w } = await stepWorld(s);
  const session = sessionOf(await w.dispatch.launch(ADA, forStep(ROOT, "review")));
  expect((await runPlace(w.runs, "work", session))?.entry).toBe(2);
});
test("a_child_without_a_branch_takes_its_parents_tip", async () => {
  const { s, w } = await stepWorld();
  s.positions.set(CHILD, at(CHILD, "build"));
  const session = sessionOf(await w.dispatch.launch(ADA, forStep(CHILD, "build")));
  expect(await runPlace(w.runs, "work", session)).toMatchObject({ step: "build", tip: "abc1234" });
});
test("an_accept_whose_step_is_gone_says_to_dismiss_it", async () => {
  const { s, w } = await stepWorld();
  const item = await waiting(w, "review");
  s.positions.set(ROOT, at(ROOT, "sign"));
  expect(await w.dispatch.acceptStart(ADA, "work", item, 0)).toEqual(
    refusal(
      `${ROOT} is at step sign; a step run starts for that step or the one after it; dismiss this start`,
    ),
  );
  expect(await w.items.open("work")).toHaveLength(1);
});
