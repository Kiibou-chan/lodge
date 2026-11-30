import { expect, test } from "bun:test";
import { Conflict, LodgeError, person } from "#app";
import { events } from "./support.ts";
import { adopted, created, moveOf, workflowOf } from "./workflow-support.ts";

const AUTHOR = person("author");
async function lastMove(context: Awaited<ReturnType<typeof adopted>>, task: string) {
  return (await context.positions.moves("storage", task)).at(-1)?.seq ?? 0;
}
async function count(context: Awaited<ReturnType<typeof adopted>>) {
  return (await events(context.database)).length;
}

test("a_reversal_to_a_step_the_workflow_dropped_is_a_conflict", async () => {
  const context = await adopted(["build", "review", "fix"]);
  await context.create(created("k-task00"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "review"),
    null,
    null,
  );
  const move = await lastMove(context, "k-task00");
  await context.workflows.set(
    "storage",
    AUTHOR,
    "v2",
    workflowOf("task", ["review", "fix"]),
    {},
    null,
  );
  const before = await count(context);
  await expect(context.positions.restore("storage", AUTHOR, move, "no", null)).rejects.toThrow(
    Conflict,
  );
  expect(await count(context)).toBe(before);
  expect(await context.positions.of("storage", "k-task00")).toMatchObject({ step: "review" });
});
test("a_reversal_across_a_workflow_change_is_a_conflict_even_when_the_step_is_kept", async () => {
  const context = await adopted(["build", "review", "fix"]);
  await context.create(created("k-task00"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "review"),
    null,
    null,
  );
  const move = await lastMove(context, "k-task00");
  const next = workflowOf("task", ["build", "review", "fix", "merge"]);
  await context.workflows.set("storage", AUTHOR, "v2", next, {}, null);
  await expect(context.positions.restore("storage", AUTHOR, move, "no", null)).rejects.toThrow(
    "task workflow changed since move",
  );
});
test("a_workflow_changes_own_map_move_is_never_reversed", async () => {
  const context = await adopted(["build", "review", "fix"]);
  await context.create(created("k-task00"));
  await context.workflows.set(
    "storage",
    AUTHOR,
    "v2",
    workflowOf("task", ["review", "fix"]),
    {
      build: "review",
    },
    null,
  );
  const move = await lastMove(context, "k-task00");
  await expect(context.positions.restore("storage", AUTHOR, move, "no", null)).rejects.toThrow(
    Conflict,
  );
});
test("restoring_a_placement_or_a_reversal_is_refused", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  const placement = await lastMove(context, "k-task00");
  await expect(context.positions.restore("storage", AUTHOR, placement, "no", null)).rejects.toThrow(
    "is a placement",
  );
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "review"),
    null,
    null,
  );
  await context.positions.restore(
    "storage",
    AUTHOR,
    await lastMove(context, "k-task00"),
    "x",
    null,
  );
  const reversal = await lastMove(context, "k-task00");
  await expect(context.positions.restore("storage", AUTHOR, reversal, "no", null)).rejects.toThrow(
    LodgeError,
  );
  await expect(context.positions.restore("storage", AUTHOR, reversal, "no", null)).rejects.toThrow(
    "is a reversal",
  );
});
test("a_reversal_out_of_done_writes_task_done", async () => {
  const context = await adopted();
  await context.create(created("k-task00"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "done"),
    {
      change: "done",
      id: "k-task00",
    },
    null,
  );
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "done", "fix"),
    {
      change: "reopened",
      id: "k-task00",
      reason: "a gap",
      where: "chat",
      when: null,
    },
    null,
  );
  const move = await lastMove(context, "k-task00");
  expect(await context.positions.restore("storage", AUTHOR, move, "wrong", null)).toMatchObject({
    step: "done",
  });
  expect((await events(context.database)).at(-1)?.kind).toBe("task-done");
  expect((await context.tasks.tasks("storage"))[0]?.state).toBe("done");
});
test("a_reversal_whose_task_change_is_refused_writes_nothing", async () => {
  const context = await adopted();
  await context.workflows.set(
    "storage",
    AUTHOR,
    "p",
    workflowOf("plan", ["plan", "build"]),
    {},
    null,
  );
  await context.create(created("k-plan00", "plan"));
  await context.create(created("k-task00", "task", "k-plan00"));
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-task00", "build", "done"),
    {
      change: "done",
      id: "k-task00",
    },
    null,
  );
  const move = await lastMove(context, "k-task00");
  await context.positions.move(
    "storage",
    AUTHOR,
    moveOf("k-plan00", "plan", "done"),
    {
      change: "done",
      id: "k-plan00",
    },
    null,
  );
  const before = await count(context);
  await expect(context.positions.restore("storage", AUTHOR, move, "wrong", null)).rejects.toThrow(
    "reopen the plan first",
  );
  expect(await count(context)).toBe(before);
  expect(await context.positions.of("storage", "k-task00")).toMatchObject({ step: "done" });
});
