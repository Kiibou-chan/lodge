import { expect, test } from "bun:test";
import { changedTask, type Task, type TaskChange, taskRefusal } from "#core";

const PEOPLE = new Set(["ada"]);
const CREATED = {
  change: "created",
  id: "k-000001",
  title: "Draw the page",
  text: "",
  kind: "task",
  parent: null,
  assignee: null,
  step: "",
  builtFrom: null,
} as const satisfies TaskChange;
function fold(...steps: readonly (readonly [TaskChange, string, string])[]): Task {
  let task: Task | undefined;
  for (const [change, at, by] of steps) {
    const state = new Map(task ? [[task.id, task]] : []);
    expect(taskRefusal(state, PEOPLE, change, "person")).toBeNull();
    task = changedTask(task, change, at, by);
  }
  if (!task) throw new Error("no steps");
  return task;
}

test("a_new_task_has_no_marks", () => {
  expect(fold([CREATED, "T1", "agent"])).toMatchObject({
    stepSet: null,
    markedDone: null,
    reopened: null,
    branch: null,
  });
});
test("step_done_and_reopen_keep_who_and_when", () => {
  const task = fold(
    [CREATED, "T1", "agent planner"],
    [{ change: "step", id: "k-000001", step: "build" }, "T2", "agent builder"],
    [{ change: "done", id: "k-000001" }, "T3", "agent builder"],
    [
      {
        change: "reopened",
        id: "k-000001",
        reason: "The form is blank.",
        where: "review of the page",
        when: "2026-10-29 10:00",
      },
      "T4",
      "ada",
    ],
  );
  expect([task.stepSet, task.markedDone, task.reopened, task.state] as unknown[]).toEqual([
    { by: "agent builder", at: "T2" },
    { by: "agent builder", at: "T3" },
    {
      by: "ada",
      at: "T4",
      reason: "The form is blank.",
      where: "review of the page",
      when: "2026-10-29 10:00",
    },
    "open",
  ]);
});
test("reopening_needs_the_place_of_the_words", () => {
  const done = fold([CREATED, "T1", "agent"], [{ change: "done", id: "k-000001" }, "T2", "agent"]);
  expect(
    taskRefusal(
      new Map([[done.id, done]]),
      PEOPLE,
      {
        change: "reopened",
        id: done.id,
        reason: "Why.",
        where: " ",
        when: null,
      },
      "person",
    ),
  ).toEqual({ kind: "usage", message: "sending a task back needs where, the place of the words" });
});
test("built_from_is_set_and_cleared_after_creation", () => {
  const set = fold(
    [CREATED, "T1", "agent"],
    [{ change: "built-from", id: "k-000001", builtFrom: "a-3m8qk2" }, "T2", "agent"],
  );
  expect(set.builtFrom).toBe("a-3m8qk2");
  const state = new Map([[set.id, set]]);
  expect(
    taskRefusal(
      state,
      PEOPLE,
      { change: "built-from", id: set.id, builtFrom: "d-3m8qk2" },
      "person",
    ),
  ).toEqual({
    kind: "usage",
    message: "a task is built from an artefact ID: a- and six characters",
  });
  expect(
    changedTask(set, { change: "built-from", id: set.id, builtFrom: null }, "T3", "agent")
      .builtFrom,
  ).toBeNull();
  expect(
    taskRefusal(state, PEOPLE, { change: "built-from", id: "k-nosuch", builtFrom: null }, "person"),
  ).toEqual({ kind: "not-found", message: "no task named k-nosuch" });
});
