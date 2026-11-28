import { expect, test } from "bun:test";
import { changedTask, mintId, type Task, type TaskChange, taskRefusal } from "#core";

const AT = "2026-10-29T09:30:00+01:00";
const PEOPLE = new Set(["ada"]);
function created(id: string, extra: Partial<Extract<TaskChange, { change: "created" }>> = {}) {
  return {
    change: "created",
    id,
    title: "Draw the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
    ...extra,
  } as const satisfies TaskChange;
}
function tasks(...changes: readonly TaskChange[]): Map<string, Task> {
  const map = new Map<string, Task>();
  for (const change of changes) {
    expect(taskRefusal(map, PEOPLE, change, "person")).toBeNull();
    map.set(change.id, changedTask(map.get(change.id), change, AT, "agent"));
  }
  return map;
}
const PLAN = created("k-plan00", { kind: "plan", title: "Build the page" });
const CHILD = created("k-child0", { parent: "k-plan00" });

test("mint_id_mints_task_ids", () => {
  expect(mintId("k", new Uint8Array(8))).toBe("k-000000");
});
test("a_created_task_is_open_with_its_fields", () => {
  const task = changedTask(
    undefined,
    created("k-000001", { assignee: "ada", step: "mock", builtFrom: "a-000001" }),
    AT,
    "agent planner",
  );
  expect(task).toEqual({
    id: "k-000001",
    title: "Draw the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: "ada",
    step: "mock",
    state: "open",
    builtFrom: "a-000001",
    created: AT,
    by: "agent planner",
    stepSet: null,
    markedDone: null,
    reopened: null,
    branch: null,
  });
});
test("changes_move_assignee_step_and_state", () => {
  const state = tasks(
    created("k-000001"),
    { change: "assigned", id: "k-000001", assignee: "ada" },
    { change: "step", id: "k-000001", step: "review" },
    { change: "done", id: "k-000001" },
  );
  expect(state.get("k-000001")).toMatchObject({ assignee: "ada", step: "review", state: "done" });
  const reopened = changedTask(
    state.get("k-000001"),
    { change: "reopened", id: "k-000001", reason: "The page is blank.", where: "chat", when: null },
    AT,
    "ada",
  );
  expect(reopened.state).toBe("open");
});
test("a_change_to_a_missing_task_cannot_be_folded", () => {
  expect(() => changedTask(undefined, { change: "done", id: "k-000001" }, AT, "ada")).toThrow();
});
test.each([
  [created("k-000001", { title: "" }), "usage", "title"],
  [created("k-000001", { title: "Two\nlines" }), "usage", "title"],
  [created("k-000001", { step: "a\nb" }), "usage", "step"],
  [created("k-000001", { assignee: "bo" }), "usage", "bo is not a person of this project"],
  [created("k-000001", { builtFrom: "d-000001" }), "usage", "artefact ID"],
  [created("k-000001", { parent: "k-nosuch" }), "not-found", "no task named k-nosuch"],
  [created("k-000001", { parent: "k-plan00", kind: "plan" }), "usage", "a plan has no parent"],
] as const)("refused_creations %#", (change, kind, words) => {
  const refusal = taskRefusal(tasks(PLAN), PEOPLE, change, "person");
  expect(refusal?.kind).toBe(kind);
  expect(refusal?.message).toContain(words);
});
test("an_id_is_taken_once", () => {
  expect(taskRefusal(tasks(PLAN), PEOPLE, PLAN, "person")).toEqual({
    kind: "conflict",
    message: "a task already exists under ID k-plan00",
  });
});
test("only_a_plan_has_children_and_children_are_one_level_deep", () => {
  const state = tasks(PLAN, CHILD);
  expect(taskRefusal(state, PEOPLE, created("k-000002", { parent: "k-child0" }), "person")).toEqual(
    {
      kind: "usage",
      message: "k-child0 is a task, not a plan; only a plan has children, one level deep",
    },
  );
  expect(state.get("k-child0")?.parent).toBe("k-plan00");
});
test("a_plan_waits_until_every_child_is_done", () => {
  const state = tasks(PLAN, CHILD, created("k-child1", { parent: "k-plan00" }));
  expect(taskRefusal(state, PEOPLE, { change: "done", id: "k-plan00" }, "person")).toEqual({
    kind: "conflict",
    message: "k-plan00 has open children: k-child0, k-child1",
  });
  const done = tasks(
    PLAN,
    CHILD,
    { change: "done", id: "k-child0" },
    { change: "done", id: "k-plan00" },
  );
  expect(done.get("k-plan00")?.state).toBe("done");
});
test("a_done_plan_takes_no_open_child", () => {
  const state = tasks(
    PLAN,
    CHILD,
    { change: "done", id: "k-child0" },
    { change: "done", id: "k-plan00" },
  );
  expect(
    taskRefusal(state, PEOPLE, created("k-000002", { parent: "k-plan00" }), "person")?.message,
  ).toBe("k-plan00 is done; reopen it first");
  expect(
    taskRefusal(
      state,
      PEOPLE,
      {
        change: "reopened",
        id: "k-child0",
        reason: "Again.",
        where: "chat",
        when: null,
      },
      "person",
    )?.message,
  ).toBe("its plan k-plan00 is done; reopen the plan first");
});
test.each([
  [{ change: "done", id: "k-000001" }, "k-000001 is done already"],
  [{ change: "step", id: "k-000001", step: "more" }, "k-000001 is done; reopen it first"],
] as const)("a_done_task_refuses %#", (change, message) => {
  const state = tasks(created("k-000001"), { change: "done", id: "k-000001" });
  expect(taskRefusal(state, PEOPLE, change, "person")).toEqual({ kind: "conflict", message });
});
test("reopening_needs_a_done_task_and_a_reason", () => {
  const state = tasks(created("k-000001"));
  expect(
    taskRefusal(
      state,
      PEOPLE,
      {
        change: "reopened",
        id: "k-000001",
        reason: "Why.",
        where: "chat",
        when: null,
      },
      "person",
    ),
  ).toEqual({ kind: "conflict", message: "k-000001 is open" });
  const done = tasks(created("k-000001"), { change: "done", id: "k-000001" });
  expect(
    taskRefusal(
      done,
      PEOPLE,
      {
        change: "reopened",
        id: "k-000001",
        reason: "  ",
        where: "chat",
        when: null,
      },
      "person",
    )?.kind,
  ).toBe("usage");
});
test("changes_to_a_missing_task_are_not_found", () => {
  for (const change of [
    { change: "assigned", id: "k-000009", assignee: null },
    { change: "step", id: "k-000009", step: "x" },
    { change: "done", id: "k-000009" },
    { change: "reopened", id: "k-000009", reason: "x", where: "chat", when: null },
  ] as const)
    expect(taskRefusal(new Map(), PEOPLE, change, "person")).toEqual({
      kind: "not-found",
      message: "no task named k-000009",
    });
});
test("assigning_checks_the_person_and_nobody_is_allowed", () => {
  const state = tasks(created("k-000001"));
  expect(
    taskRefusal(state, PEOPLE, { change: "assigned", id: "k-000001", assignee: "bo" }, "person")
      ?.kind,
  ).toBe("usage");
  expect(
    taskRefusal(state, PEOPLE, { change: "assigned", id: "k-000001", assignee: null }, "person"),
  ).toBeNull();
});
test("only_a_person_sends_a_task_back_whatever_the_port", () => {
  const done = tasks(created("k-000001"), { change: "done", id: "k-000001" });
  const change = {
    change: "reopened",
    id: "k-000001",
    reason: "Why.",
    where: "chat",
    when: null,
  } as const;
  expect(taskRefusal(done, PEOPLE, change, "agent")).toEqual({
    kind: "forbidden",
    message: "only a person sends a task back; an agent token cannot reopen a task",
  });
  expect(taskRefusal(done, PEOPLE, change, "person")).toBeNull();
});
test.each([
  [{ where: "chat\nroom", when: null }, "sending a task back needs where on one line"],
  [{ where: "chat", when: "10:00\n11:00" }, "sending a task back needs when on one line"],
] as const)("a_reopens_where_and_when_are_one_line %#", (said, message) => {
  const done = tasks(created("k-000001"), { change: "done", id: "k-000001" });
  expect(
    taskRefusal(
      done,
      PEOPLE,
      { change: "reopened", id: "k-000001", reason: "Why.", ...said },
      "person",
    ),
  ).toEqual({ kind: "usage", message });
});
