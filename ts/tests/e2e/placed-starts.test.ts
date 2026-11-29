import { expect, test } from "bun:test";
import { person } from "#app";
import type { Workflow } from "#core";
import { moveOf, workflowOf } from "../store/workflow-support.ts";
import { flowServer } from "./workflow-flow-support.ts";

const AUTHOR = person("author");
function flow(names: string[]): Workflow {
  const base = workflowOf("task", names);
  return {
    ...base,
    steps: base.steps.map((s) => ({
      ...s,
      acts: { kind: "agent", role: "builder" },
      starts: "suggest",
      movesOn: { kind: "go" },
    })),
  };
}

test("creation_adoption_and_mapping_offer_only_after_placement_commits", async () => {
  const w = await flowServer();
  await w.options.projects.create("work", "author");
  const before = await w.call("task-new", { title: "Before adoption", assignee: "author" });
  await w.workflow.workflows.adoptMany(
    "work",
    AUTHOR,
    [{ text: "Flow", workflow: flow(["build"]) }],
    {},
    null,
  );
  expect(await w.options.startItems.open("work")).toMatchObject([
    { task: before.id, step: "build", entry: 1 },
  ]);
  const after = await w.call("task-new", { title: "After adoption", assignee: "author" });
  expect(await w.options.startItems.open("work")).toHaveLength(2);
  expect(await w.position(after.id)).toMatchObject({ step: "build", entry: 1 });
  await w.workflow.workflows.set(
    "work",
    AUTHOR,
    "Mapped flow",
    flow(["review"]),
    { build: "review" },
    null,
  );
  const items = await w.options.startItems.open("work");
  expect(
    items
      .filter((i) => i.step === "review")
      .map((i) => i.task)
      .sort(),
  ).toEqual([before.id, after.id].sort());
  expect(w.received).toEqual([]);
  await w.close();
});

test("restoring_a_position_reoffers_a_dismissed_start_at_the_restored_entry", async () => {
  const w = await flowServer();
  await w.options.projects.create("work", "author");
  await w.workflow.workflows.set("work", AUTHOR, "Flow", flow(["build", "review"]), {}, null);
  const task = await w.call("task-new", { title: "Restore", assignee: "author" });
  const [item] = await w.options.startItems.open("work");
  if (!item) throw new Error("missing creation start");
  await w.asPerson("start-dismiss", { item: item.id });
  await w.workflow.positions.move("work", AUTHOR, moveOf(task.id, "build", "review"), null, null);
  const move = (await w.workflow.positions.moves("work", task.id)).at(-1);
  if (!move) throw new Error("missing move");
  await w.workflow.positions.restore("work", AUTHOR, move.seq, "Wait", null);
  expect(await w.position(task.id)).toMatchObject({ step: "build", entry: 1 });
  expect((await w.options.startItems.open("work")).filter((i) => i.step === "build")).toMatchObject(
    [{ task: task.id, entry: 1 }],
  );
  expect(w.received).toEqual([]);
  await w.close();
});

test("dismissed_starts_stay_dismissed_after_workflow_notifications", async () => {
  const w = await flowServer();
  await w.options.projects.create("work", "author");
  await w.workflow.workflows.set("work", AUTHOR, "Flow", flow(["build"]), {}, null);
  const task = await w.call("task-new", { title: "Dismissed", assignee: "author" });
  const [item] = await w.options.startItems.open("work");
  if (!item) throw new Error("missing creation start");
  await w.asPerson("start-dismiss", { item: item.id });
  expect(await w.options.startItems.open("work")).toEqual([]);
  await w.workflow.workflows.set("work", AUTHOR, "Same steps", flow(["build"]), {}, null);
  expect(await w.position(task.id)).toMatchObject({ step: "build", entry: 1 });
  expect(await w.options.startItems.open("work")).toEqual([]);
  await w.workflow.workflows.adoptMany(
    "work",
    AUTHOR,
    [{ text: "Plan", workflow: workflowOf("plan", ["plan"]) }],
    {},
    null,
  );
  expect(await w.options.startItems.open("work")).toEqual([]);
  expect(w.received).toEqual([]);
  await w.close();
});

test("a_sibling_move_or_restore_does_not_reoffer_a_dismissed_start", async () => {
  const w = await flowServer();
  await w.options.projects.create("work", "author");
  const base = workflowOf("plan", ["build"]);
  const planFlow: Workflow = {
    ...base,
    steps: base.steps.map((s) => ({ ...s, movesOn: { kind: "children-done" } })),
  };
  await w.workflow.workflows.adoptMany(
    "work",
    AUTHOR,
    [
      { text: "Plan", workflow: planFlow },
      { text: "Task", workflow: flow(["build", "review"]) },
    ],
    {},
    null,
  );
  const parent = await w.call("task-new", { title: "Plan", kind: "plan", assignee: "author" });
  const first = await w.call("task-new", { title: "First", parent: parent.id, assignee: "author" });
  const second = await w.call("task-new", {
    title: "Second",
    parent: parent.id,
    assignee: "author",
  });
  const [item] = await w.options.startItems.open("work");
  expect(item).toMatchObject({ task: first.id, step: "build", entry: 1 });
  if (!item) throw new Error("missing first start");
  await w.asPerson("start-dismiss", { item: item.id });
  await w.workflow.positions.move("work", AUTHOR, moveOf(second.id, "build", "review"), null, null);
  expect((await w.options.startItems.open("work")).filter((i) => i.task === first.id)).toEqual([]);
  const move = (await w.workflow.positions.moves("work", second.id)).at(-1);
  if (!move) throw new Error("missing sibling move");
  await w.workflow.positions.restore("work", AUTHOR, move.seq, "Wait", null);
  expect((await w.options.startItems.open("work")).filter((i) => i.task === first.id)).toEqual([]);
  expect(w.received).toEqual([]);
  await w.close();
});
