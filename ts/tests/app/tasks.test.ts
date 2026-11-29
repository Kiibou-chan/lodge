import { expect, test } from "bun:test";
import {
  agent,
  Conflict,
  Forbidden,
  LodgeError,
  NotFound,
  ProjectTasks,
  person,
  taskError,
  type Workflows,
} from "#app";
import { TaskKind, type Workflow } from "#core";
import { CountingIds } from "./fakes.ts";
import { MemoryTasks } from "./task-fakes.ts";

function setup(actor = agent("planner")) {
  const port = new MemoryTasks(),
    ids = new CountingIds();
  return { port, ids, tasks: new ProjectTasks(port, ids, "work", actor) };
}

test("create_mints_a_k_id_and_records_the_change", async () => {
  const { port, tasks } = setup();
  const task = await tasks.create({ title: "Build the page", kind: "plan" });
  expect(task).toMatchObject({
    id: "k-111111",
    title: "Build the page",
    text: "",
    kind: "plan",
    parent: null,
    assignee: null,
    step: "",
    state: "open",
    builtFrom: null,
    by: "agent planner",
  });
  expect(port.changes).toEqual([
    {
      project: "work",
      actor: "agent planner",
      change: {
        change: "created",
        id: "k-111111",
        title: "Build the page",
        text: "",
        kind: "plan",
        parent: null,
        assignee: null,
        step: "",
        builtFrom: null,
      },
    },
  ]);
});
test("create_draws_again_when_an_id_is_taken", async () => {
  const { tasks, ids } = setup();
  await tasks.create({ title: "One" });
  ids.next = 1;
  expect((await tasks.create({ title: "Two" })).id).toBe("k-222222");
});
test("list_puts_children_inside_their_plan_in_creation_order", async () => {
  const { tasks } = setup();
  const plan = await tasks.create({ title: "Plan", kind: "plan" });
  const lone = await tasks.create({ title: "Lone" });
  const first = await tasks.create({ title: "First", parent: plan.id });
  const second = await tasks.create({ title: "Second", parent: plan.id });
  const listed = await tasks.list();
  expect(listed.items.map((item) => [item.task.id, item.children.map((c) => c.id)])).toEqual([
    [plan.id, [first.id, second.id]],
    [lone.id, []],
  ]);
});
test("show_answers_the_task_with_its_children", async () => {
  const { tasks } = setup();
  const plan = await tasks.create({ title: "Plan", kind: "plan" });
  const child = await tasks.create({ title: "Child", parent: plan.id, assignee: "ada" });
  expect(await tasks.show(plan.id)).toEqual({ task: plan, children: [child] });
  expect(await tasks.show(child.id)).toEqual({ task: child, children: [] });
  expect(tasks.show("k-nosuch")).rejects.toThrow(NotFound);
});
test("assign_step_done_and_reopen_answer_the_changed_task", async () => {
  const { port, tasks } = setup(person("ada"));
  const { id } = await tasks.create({ title: "Draw" });
  expect((await tasks.assign(id, "ada")).assignee).toBe("ada");
  expect((await tasks.assign(id, null)).assignee).toBeNull();
  expect((await tasks.step(id, "review")).step).toBe("review");
  expect((await tasks.done(id)).state).toBe("done");
  expect((await tasks.builtFrom(id, "a-000001")).builtFrom).toBe("a-000001");
  expect((await tasks.reopen(id, "The page is blank.", "review", null)).state).toBe("open");
  expect(port.changes.at(-1)).toEqual({
    project: "work",
    actor: "ada",
    change: { change: "reopened", id, reason: "The page is blank.", where: "review", when: null },
  });
});
test("refusals_become_the_app_errors", () => {
  expect(taskError({ kind: "not-found", message: "no task named k-1" })).toBeInstanceOf(NotFound);
  expect(taskError({ kind: "conflict", message: "k-1 is open" })).toBeInstanceOf(Conflict);
  const usage = taskError({ kind: "usage", message: "bad" });
  expect([usage.constructor, usage.message]).toEqual([LodgeError, "bad"]);
});
test("a_refused_change_records_nothing", async () => {
  const { port, tasks } = setup();
  const { id } = await tasks.create({ title: "Draw" });
  expect(tasks.reopen(id, "Why.", "chat", null)).rejects.toThrow(Forbidden);
  expect(tasks.create({ title: "Child", parent: id })).rejects.toThrow(LodgeError);
  expect(tasks.create({ title: "x", assignee: "bo" })).rejects.toThrow("bo is not a person");
  expect(port.changes).toHaveLength(1);
});
test("only_a_person_sends_a_task_back", async () => {
  const { port, tasks } = setup();
  const { id } = await tasks.create({ title: "Draw" });
  await tasks.done(id);
  expect(tasks.reopen(id, "Why.", "chat", null)).rejects.toThrow(
    new Forbidden("only a person sends a task back; an agent token cannot reopen a task"),
  );
  expect(port.changes).toHaveLength(2);
  const ada = new ProjectTasks(port, new CountingIds(), "work", person("ada"));
  expect((await ada.reopen(id, "Why.", "chat", "2026-10-29 10:00")).reopened).toMatchObject({
    by: "ada",
    reason: "Why.",
    where: "chat",
    when: "2026-10-29 10:00",
  });
});
// A workflow port answering a current workflow for the given kinds alone.
function adopted(kinds: readonly TaskKind[] = [TaskKind.PLAN, TaskKind.TASK]): Workflows {
  const stored = {
    project: "work",
    version: 1,
    text: "",
    workflow: {} as Workflow,
    by: "ada",
    at: "2026-11-28T09:30:00+01:00",
  };
  return {
    current: async (_project, kind) => (kinds.includes(kind) ? stored : null),
    history: async () => [],
    preview: async () => {},
    set: async () => stored,
    adoptMany: async () => [stored],
  };
}
const FOLLOWS = "this project follows a workflow: use lodge task back or a go";
const STARTS =
  "this project follows a workflow: a new task starts at its workflow's first step; leave out --step";
test("a_step_change_on_an_adopted_project_is_refused_naming_task_back", async () => {
  const port = new MemoryTasks();
  const free = new ProjectTasks(port, new CountingIds(), "work", person("ada"));
  const { id } = await free.create({ title: "Draw" });
  await free.done(id);
  const tasks = new ProjectTasks(port, new CountingIds(2), "work", person("ada"), adopted());
  await expect(tasks.step(id, "review")).rejects.toThrow(new Conflict(FOLLOWS));
  await expect(tasks.reopen(id, "Why.", "chat", null)).rejects.toThrow(new Conflict(FOLLOWS));
  const open = await tasks.create({ title: "Sketch" });
  await expect(tasks.done(open.id)).rejects.toThrow(new Conflict(FOLLOWS));
  expect((await tasks.assign(open.id, "ada")).assignee).toBe("ada");
  expect(port.changes.map((c) => c.change.change)).toEqual([
    "created",
    "done",
    "created",
    "assigned",
  ]);
});
test("a_new_task_with_a_step_on_an_adopted_project_is_told_to_leave_out_the_step", async () => {
  const tasks = new ProjectTasks(
    new MemoryTasks(),
    new CountingIds(),
    "work",
    person("ada"),
    adopted(),
  );
  await expect(tasks.create({ title: "Stepped", step: "review" })).rejects.toThrow(
    new Conflict(STARTS),
  );
});
test("adoption_is_judged_by_the_tasks_own_kind", async () => {
  const tasks = new ProjectTasks(
    new MemoryTasks(),
    new CountingIds(),
    "work",
    person("ada"),
    adopted([TaskKind.PLAN]),
  );
  const plan = await tasks.create({ title: "Plan", kind: "plan" });
  const task = await tasks.create({ title: "Draw", step: "sketch" });
  expect((await tasks.step(task.id, "review")).step).toBe("review");
  expect((await tasks.done(task.id)).state).toBe("done");
  await expect(tasks.done(plan.id)).rejects.toThrow(new Conflict(FOLLOWS));
  await expect(tasks.create({ title: "Plan two", kind: "plan", step: "x" })).rejects.toThrow(
    new Conflict(STARTS),
  );
});
test("a_project_with_no_current_workflow_keeps_the_free_text_step", async () => {
  const tasks = new ProjectTasks(
    new MemoryTasks(),
    new CountingIds(),
    "work",
    person("ada"),
    adopted([]),
  );
  const { id } = await tasks.create({ title: "Draw", step: "sketch" });
  expect((await tasks.step(id, "review")).step).toBe("review");
  expect((await tasks.done(id)).state).toBe("done");
});
test("a_person_names_a_tasks_branch", async () => {
  const { port, tasks } = setup(person("ada"));
  const { id } = await tasks.create({ title: "Plan", kind: "plan" });
  expect((await tasks.branch(id, "lodge/the-page")).branch).toBe("lodge/the-page");
  expect(port.changes.at(-1)?.change).toEqual({ change: "branch", id, branch: "lodge/the-page" });
});
