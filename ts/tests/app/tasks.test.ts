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
} from "#app";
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
