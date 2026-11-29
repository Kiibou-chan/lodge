import { expect, test } from "bun:test";
import { rebuild } from "#store";
import { flowServer } from "./workflow-flow-support.ts";
import { legacyEvents, snapshot } from "./workflow-replay-support.ts";

test("every_projection_rebuilds_with_historical_and_workflow_events_together", async () => {
  const w = await flowServer();
  w.clock.standStill();
  await w.task("work", "k-01d000", "Legacy task");
  const old = await legacyEvents(w.database);
  expect(await w.position("k-01d000")).toBeNull();
  expect(await w.asPerson("held")).toHaveLength(2);
  expect(await w.call("session-show", { session: "r-01d000" })).toMatchObject({
    place: null,
    stamp: null,
  });
  expect(
    (await w.options.startItems.open("work")).find((i) => i.id === String(old.start)),
  ).toMatchObject({ step: null, role: null });
  expect(await w.options.artefacts.reviews("work", "k-01d000")).toMatchObject([
    { findings: null, uploader: null },
  ]);
  expect(await w.call("task-usage", { id: "k-01d000" })).toMatchObject([
    { step: "", entry: 0, unstamped: 1 },
  ]);
  const adoption = await w.relay("workflow-change", { adopt: true });
  await w.asPerson("approve", { seq: adoption.seq });
  await w.relay("repository-change", { repository: "/synthetic/repository" });
  const plan = await w.call("task-new", { title: "New plan", kind: "plan", assignee: "author" });
  await w.upload(plan.id, "mock", "mock.md");
  const reversed = await w.relay("go", { task: plan.id });
  await w.asPerson("decline", { seq: reversed.seq, reason: "Correct the mock." });
  const confirmed = await w.relay("go", { task: plan.id });
  await w.asPerson("approve", { seq: confirmed.seq });
  const planner = await w.launchStep(plan.id, "plan");
  await w.call(
    "session-usage",
    {
      session: planner.session,
      usage: {
        synthetic: { input: 7, output: 2, cacheRead: 0, cacheWrite: 0 },
      },
    },
    planner.token ?? undefined,
  );
  await w.upload(plan.id, "plan", "plan.md");
  await w.review(plan.id, "plan-review", "No findings.");
  await w.call("task-check", { id: "k-01d000" });
  await w.asPerson("task-assign", { id: "k-01d000", assignee: "author" });
  await w.options.startItems.wait("work", {
    task: "k-01d000",
    agent: "claude-code",
    starter: "person",
    root: "k-01d000",
    reason: "held",
    step: "build",
    role: "builder",
    entry: 1,
  });
  await w.asPerson("approve", { seq: old.held });
  const live = await snapshot(w.database);
  const events = await w.database.db.selectFrom("events").selectAll().orderBy("seq").execute();
  await rebuild(w.database);
  expect(await snapshot(w.database)).toEqual(live);
  expect(await w.database.db.selectFrom("events").selectAll().orderBy("seq").execute()).toEqual(
    events,
  );
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-review", entry: 1 });
  expect(await w.options.artefacts.reviews("work", plan.id)).toMatchObject([
    { findings: [], uploader: { run: expect.any(String) }, step: "plan-review", entry: 1 },
  ]);
  expect(await w.call("task-usage", { id: plan.id })).toMatchObject([
    { step: "plan", entry: 1, counts: { input: 7, output: 2 }, unstamped: 0 },
  ]);
  expect(await w.asPerson("held")).toContainEqual(expect.objectContaining({ kind: "add" }));
  await w.close();
});
