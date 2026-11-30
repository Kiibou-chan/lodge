import { expect, test } from "bun:test";
import { flowServer } from "./workflow-flow-support.ts";

test("a_plan_reaches_merge_through_reviews_and_ordered_children", async () => {
  const w = await flowServer();
  w.clock.standStill();
  const { call, asPerson: person } = w;
  await w.options.projects.create("work", "author");
  const adoption = await w.relay("workflow-change", { adopt: true });
  expect(adoption.state).toBe("open");
  await person("approve", { seq: adoption.seq });
  const head = await w.database.db.selectFrom("heads").selectAll().execute();
  const repository = await w.relay("repository-change", { repository: "/synthetic/repository" });
  expect(repository.state).toBe("flagged");
  expect(await w.options.workflow?.settings.of("work")).toMatchObject({
    repository: "/synthetic/repository",
  });
  const plan = await call("task-new", {
    title: "Synthetic plan",
    kind: "plan",
    assignee: "author",
  });
  expect(await w.options.workflow?.positions.of("work", plan.id)).toMatchObject({
    step: "mock",
    entry: 1,
  });
  await w.upload(plan.id, "mock", "mock.md");
  const first = await w.relay("go", { task: plan.id });
  expect(first.state).toBe("flagged");
  expect(await w.position(plan.id)).toMatchObject({ step: "plan", entry: 1 });
  await person("decline", { seq: first.seq, reason: "Wait for a correction." });
  expect(await w.position(plan.id)).toMatchObject({ step: "mock", entry: 1, entries: { mock: 1 } });
  const second = await w.relay("go", { task: plan.id });
  expect((await call("brief", { task: plan.id })).workflow.moves).toContainEqual(
    expect.objectContaining({ relayed: second.seq, basis: "reported", confirmed: false }),
  );
  await person("approve", { seq: second.seq });
  expect((await call("brief", { task: plan.id })).workflow.moves).toContainEqual(
    expect.objectContaining({ relayed: second.seq, basis: "go", confirmed: true }),
  );
  expect(await w.position(plan.id)).toMatchObject({ step: "plan", entry: 1 });
  await w.launchStep(plan.id, "plan");
  await w.upload(plan.id, "plan", "plan.md");
  const reviewer = await w.launchStep(plan.id, "plan-review");
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-review", entry: 1 });
  const forged = await w.upload(
    plan.id,
    "review",
    `${reviewer.session}.md`,
    `Run ${reviewer.session}\n\nNo findings.`,
  );
  expect(forged.review.uploader).toBeNull();
  expect(forged.settled).toBe("stay");
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-review", entry: 1 });
  await w.review(plan.id, "plan-review", "No findings.", reviewer);
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-review" });
  await w.review(plan.id, "plan-review", "## Important\n- Correct the plan.");
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-fix", entry: 1 });
  await w.launchStep(plan.id, "plan-fix");
  await w.upload(plan.id, "plan", "plan.md", "Corrected plan.");
  await w.review(plan.id, "plan-review", "No findings.");
  expect(await w.position(plan.id)).toMatchObject({ step: "plan-review", entry: 2 });
  const children = [];
  for (const title of ["First child", "Second child"]) {
    children.push(await call("task-new", { title, parent: plan.id, assignee: "author" }));
  }
  expect(await w.launch(children[0].id, "build")).toMatchObject({
    kind: "refused",
    why: expect.stringContaining("parent"),
  });
  await w.review(plan.id, "plan-review", "No findings.");
  expect(await w.position(plan.id)).toMatchObject({ step: "build" });
  const [firstChild, secondChild] = children;
  expect(await w.launch(secondChild.id, "build")).toMatchObject({
    kind: "refused",
    why: expect.stringContaining(firstChild.id),
  });
  for (const child of children) {
    const builder = await w.launchStep(child.id, "build");
    await w.upload(child.id, "report", "report.md");
    await call(
      "session-steps",
      {
        session: builder.session,
        steps: [
          { text: "committed", state: "done", commit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
          { text: "pushed", state: "done", commit: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" },
        ],
      },
      builder.token ?? undefined,
    );
    expect(await call("task-check", { id: child.id })).toMatchObject({
      checks: [{ outcome: "confirmed" }, { outcome: "confirmed" }],
    });
    await w.review(child.id, "review", "No findings.");
    expect(await w.position(child.id)).toMatchObject({ step: "done" });
    if (child.id === firstChild.id)
      expect(await w.position(plan.id)).toMatchObject({ step: "build" });
  }
  expect(await w.position(plan.id)).toMatchObject({ step: "review" });
  for (let round = 1; round <= 3; round++) {
    await w.review(plan.id, "review", "## Important\n- Correct the report.");
    expect(await w.position(plan.id)).toMatchObject({ step: "fix", entry: round });
    if (round === 3)
      expect(await call("task-flags", { id: plan.id })).toEqual([
        {
          task: plan.id,
          flags: expect.arrayContaining([{ kind: "fix-round", step: "fix", round: 3 }]),
        },
      ]);
    await w.launchStep(plan.id, "fix");
    await w.upload(plan.id, "report", "report.md", `Fix round ${round}.`);
  }
  const silent = await w.launchStep(plan.id, "review");
  await w.clock.sleep(31 * 60);
  expect(await call("task-flags", { id: plan.id })).toEqual([
    {
      task: plan.id,
      flags: expect.arrayContaining([
        { kind: "silent", run: silent.session, since: expect.any(String) },
      ]),
    },
  ]);
  await w.review(plan.id, "review", "No findings.", silent);
  expect(await w.position(plan.id)).toMatchObject({ step: "merge" });
  await person("go", { task: plan.id });
  expect(await w.position(plan.id)).toMatchObject({ step: "done" });
  expect((await w.options.tasks.tasks("work")).find((t) => t.id === plan.id)?.state).toBe("done");
  expect(await w.database.db.selectFrom("heads").selectAll().execute()).toEqual(head);
  await w.close();
});
