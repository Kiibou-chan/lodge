import { expect, test } from "bun:test";
import { agent } from "#app";
import { ADA, AS_SESSION, dispatchWorld, ROOT, request } from "./dispatch-world.ts";
import { LAPTOP, machine } from "./start-world.ts";
import { at, role, StepWorld } from "./step-world.ts";

async function stepWorld(step = "build") {
  const s = new StepWorld();
  s.positions.set(ROOT, at(ROOT, step));
  const w = await dispatchWorld(s.deps());
  return { s, w };
}
const forStep = (step: string, seen: number | null = 0) => ({
  ...request(ROOT, "claude-code", seen),
  step,
});
const refusal = (why: string) => ({ kind: "refused" as const, why });
async function nothingWritten(w: Awaited<ReturnType<typeof dispatchWorld>>, s: StepWorld) {
  expect(w.runs.changes).toHaveLength(1);
  expect(w.items.items).toEqual([]);
  expect(w.hub.starts).toEqual([]);
  expect(s.started).toEqual([]);
}
test("a_step_launch_on_an_unadopted_project_is_refused", async () => {
  const { s, w } = await stepWorld();
  s.workflow = null;
  expect(await w.dispatch.launch(ADA, forStep("build"))).toEqual(
    refusal("this project follows no workflow"),
  );
  const plain = await dispatchWorld();
  expect(await plain.dispatch.launch(ADA, forStep("build"))).toEqual(
    refusal("this project follows no workflow"),
  );
  await nothingWritten(w, s);
});
test("a_session_without_a_role_starts_no_step_run", async () => {
  const { s, w } = await stepWorld();
  expect(await w.dispatch.launch(AS_SESSION, forStep("build", null))).toEqual(
    refusal("a session with no role starts no step run"),
  );
  expect(s.asked).toEqual([]);
  await nothingWritten(w, s);
});
test("a_step_neither_current_nor_next_is_refused", async () => {
  const { s, w } = await stepWorld();
  for (const name of ["fix", "sign", "no-such"])
    expect(await w.dispatch.launch(ADA, forStep(name))).toEqual(
      refusal(`${ROOT} is at step build; a step run starts for that step or the one after it`),
    );
  s.positions.delete(ROOT);
  expect(await w.dispatch.launch(ADA, forStep("build"))).toEqual(
    refusal(`${ROOT} is at no step of its workflow`),
  );
  await nothingWritten(w, s);
});
test("a_step_a_person_acts_is_refused", async () => {
  const { s, w } = await stepWorld("review");
  expect(await w.dispatch.launch(ADA, forStep("sign"))).toEqual(
    refusal("step sign is acted by a person, not by a session"),
  );
  await nothingWritten(w, s);
});
test("a_step_that_runs_on_the_server_or_an_unknown_place_is_refused", async () => {
  const { s, w } = await stepWorld();
  s.change("build", { runsOn: "server" });
  expect(await w.dispatch.launch(ADA, forStep("build"))).toEqual(
    refusal("a step that runs on the server is not built"),
  );
  s.change("build", { runsOn: "elsewhere" });
  expect(await w.dispatch.launch(ADA, forStep("build"))).toEqual(
    refusal("step build runs on elsewhere, which lodge does not know"),
  );
  await nothingWritten(w, s);
});
test("a_step_for_one_runner_starts_only_there", async () => {
  const { s, w } = await stepWorld();
  const desk = machine("m-desk", { "claude-code": "default", codex: "read-only", cloud: "" });
  w.hub.machines = [LAPTOP, desk];
  s.change("build", { runsOn: "runner:m-desk" });
  expect(await w.dispatch.launch(ADA, forStep("build"))).toMatchObject({
    kind: "started",
    machine: "m-desk",
  });
  w.hub.machines = [LAPTOP];
  expect(await w.dispatch.launch(ADA, forStep("build"))).toMatchObject({
    kind: "waiting",
    reason: "no-runner",
  });
});
test("an_accept_after_the_steps_role_changed_or_the_task_moved_is_refused", async () => {
  const { s, w } = await stepWorld();
  w.hub.machines = [];
  const waiting = await w.dispatch.launch(ADA, forStep("review"));
  if (waiting.kind !== "waiting") throw new Error("the start did not wait");
  w.hub.machines = [LAPTOP];
  s.change("review", { acts: role("auditor") });
  expect(await w.dispatch.acceptStart(ADA, "work", waiting.item, 0)).toEqual(
    refusal("step review is now acted by auditor; dismiss this start"),
  );
  s.change("review", { acts: role("reviewer") });
  s.positions.set(ROOT, at(ROOT, "sign"));
  expect(await w.dispatch.acceptStart(ADA, "work", waiting.item, 0)).toEqual(
    refusal(
      `${ROOT} is at step sign; a step run starts for that step or the one after it; dismiss this start`,
    ),
  );
  expect(w.hub.starts).toEqual([]);
  expect(await w.items.open("work")).toHaveLength(1);
});
test("an_accept_asks_the_gate_again_and_a_refusal_keeps_the_item", async () => {
  const { s, w } = await stepWorld();
  w.hub.machines = [];
  const waiting = await w.dispatch.launch(ADA, forStep("review"));
  if (waiting.kind !== "waiting") throw new Error("the start did not wait");
  w.hub.machines = [LAPTOP];
  s.refusals = ["no longer allowed"];
  expect(await w.dispatch.acceptStart(ADA, "work", waiting.item, 0)).toEqual(
    refusal("no longer allowed"),
  );
  expect(s.asked).toHaveLength(2);
  expect(await w.items.open("work")).toHaveLength(1);
});
test("a_session_step_start_waits_under_the_starts_setting_with_its_step", async () => {
  const { s, w } = await stepWorld();
  const reviewer = await w.dispatch.launch(ADA, forStep("review"));
  if (reviewer.kind !== "started") throw new Error("the reviewer did not start");
  await w.starts.set("work", "held", ADA);
  const own = agent(null, { id: reviewer.session, task: ROOT });
  expect(await w.dispatch.launch(own, forStep("build", null))).toMatchObject({
    kind: "waiting",
    reason: "held",
  });
  expect((await w.items.open("work")).map((i) => [i.step, i.role, i.starter])).toEqual([
    ["build", "builder", reviewer.session],
  ]);
  expect(s.started).toHaveLength(1);
});
