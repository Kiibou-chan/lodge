import { expect, test } from "bun:test";
import { changedTask, type Task, type TaskChange, TaskState, taskRefusal } from "#core";

const AT = "2026-11-28T09:30:00+01:00";
const PEOPLE = new Set(["ada"]);
const PLAN = {
  change: "created",
  id: "k-plan00",
  title: "Build the page",
  text: "",
  kind: "plan",
  parent: null,
  assignee: null,
  step: "",
  builtFrom: null,
} as const satisfies TaskChange;

function world(): Map<string, Task> {
  return new Map([[PLAN.id, changedTask(undefined, PLAN, AT, "ada")]]);
}
function done(): Map<string, Task> {
  const map = world();
  const before = map.get(PLAN.id);
  map.set(PLAN.id, changedTask(before, { change: "done", id: PLAN.id }, AT, "ada"));
  return map;
}
const BRANCH = { change: "branch", id: PLAN.id, branch: "lodge/k-plan00" } as const;
const REOPEN = {
  change: "reopened",
  id: PLAN.id,
  reason: "the review found a gap",
  where: "chat",
  when: null,
} as const;

test("a_created_task_has_no_branch_and_a_branch_change_sets_it", () => {
  const task = world().get(PLAN.id);
  expect(task?.branch).toBeNull();
  expect(task?.state).toBe(TaskState.OPEN);
  expect(changedTask(task, BRANCH, AT, "server").branch).toBe("lodge/k-plan00");
});
test("only_a_person_or_lodge_names_a_branch", () => {
  expect(taskRefusal(world(), PEOPLE, BRANCH, "person")).toBeNull();
  expect(taskRefusal(world(), PEOPLE, BRANCH, "lodge")).toBeNull();
  expect(taskRefusal(world(), PEOPLE, BRANCH, "agent")?.kind).toBe("forbidden");
  expect(taskRefusal(world(), PEOPLE, BRANCH, "relayed")?.kind).toBe("forbidden");
});
test("a_branch_is_one_line_of_text_on_a_task_that_exists", () => {
  expect(taskRefusal(world(), PEOPLE, { ...BRANCH, branch: " " }, "person")?.kind).toBe("usage");
  expect(taskRefusal(world(), PEOPLE, { ...BRANCH, branch: "a\nb" }, "person")?.kind).toBe("usage");
  expect(taskRefusal(world(), PEOPLE, { ...BRANCH, id: "k-none00" }, "lodge")?.kind).toBe(
    "not-found",
  );
});
test("a_relayed_reopen_is_accepted_and_an_agents_own_or_lodges_is_not", () => {
  expect(taskRefusal(done(), PEOPLE, REOPEN, "person")).toBeNull();
  expect(taskRefusal(done(), PEOPLE, REOPEN, "relayed")).toBeNull();
  expect(taskRefusal(done(), PEOPLE, REOPEN, "agent")?.kind).toBe("forbidden");
  expect(taskRefusal(done(), PEOPLE, REOPEN, "lodge")?.kind).toBe("forbidden");
});
test("a_child_task_takes_no_branch_of_its_own", () => {
  const child = {
    change: "created",
    id: "k-child0",
    title: "Draw",
    text: "",
    kind: "task",
    parent: PLAN.id,
    assignee: null,
    step: "",
    builtFrom: null,
  } as const satisfies TaskChange;
  const tasks = world();
  tasks.set(child.id, changedTask(undefined, child, AT, "ada"));
  for (const changer of ["person", "lodge"] as const)
    expect(
      taskRefusal(tasks, PEOPLE, { change: "branch", id: child.id, branch: "lodge/x" }, changer),
    ).toEqual({ kind: "usage", message: "k-child0 uses its plan's branch; name k-plan00's" });
});
