import { expect, test } from "bun:test";
import { person } from "#app";
import { moveOf } from "../store/workflow-support.ts";
import { flowServer } from "./workflow-flow-support.ts";

test("default_children_start_in_order_when_the_parent_gate_opens", async () => {
  const w = await flowServer();
  await w.options.projects.create("work", "author");
  const adoption = await w.relay("workflow-change", { adopt: true });
  await w.asPerson("approve", { seq: adoption.seq });
  const plan = await w.call("task-new", { title: "Plan", kind: "plan", assignee: "author" });
  await w.upload(plan.id, "mock", "mock.md");
  await w.asPerson("go", { task: plan.id });
  await w.launchStep(plan.id, "plan");
  await w.upload(plan.id, "plan", "plan.md");
  await w.review(plan.id, "plan-review", "No findings.");
  const children = [];
  for (const title of ["First", "Second"])
    children.push(await w.call("task-new", { title, parent: plan.id, assignee: "author" }));
  expect(w.received.filter((s) => s.starter === "lodge")).toHaveLength(0);
  await w.review(plan.id, "plan-review", "No findings.");
  expect(await w.position(plan.id)).toMatchObject({ step: "build" });
  expect(w.received.filter((s) => s.starter === "lodge").map((s) => s.task)).toEqual([
    children[0].id,
  ]);
  await w.workflow.positions.move(
    "work",
    person("author"),
    moveOf(children[0].id, "build", "done"),
    { change: "done", id: children[0].id },
    null,
  );
  expect(w.received.filter((s) => s.starter === "lodge").map((s) => s.task)).toEqual(
    children.map((c) => c.id),
  );
  expect(await w.options.startItems.open("work")).toEqual([]);
  await w.close();
});
