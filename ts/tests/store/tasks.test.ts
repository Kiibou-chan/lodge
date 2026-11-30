import { expect, test } from "bun:test";
import { agent, Conflict, Forbidden, LodgeError, NotFound, person, Role } from "#app";
import type { TaskChange } from "#core";
import { rebuild, SqliteTasks } from "#store";
import { events, setup, tasksOf } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
function created(id: string, extra: Partial<Extract<TaskChange, { change: "created" }>> = {}) {
  return {
    change: "created",
    id,
    title: "Draw the page",
    text: "A page with one form.",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
    ...extra,
  } as const satisfies TaskChange;
}
async function seeded() {
  const context = await setup();
  const tasks = tasksOf(context.database, context.clock);
  await tasks.change("storage", agent("planner"), created("k-plan00", { kind: "plan" }));
  await tasks.change("storage", agent("planner"), created("k-child0", { parent: "k-plan00" }));
  return { ...context, tasks };
}

test("a_change_is_an_event_and_answers_the_task", async () => {
  const { database, clock } = await setup();
  const tasks = tasksOf(database, clock);
  const task = await tasks.change("storage", agent("planner"), created("k-000001"));
  expect(task).toEqual({
    id: "k-000001",
    title: "Draw the page",
    text: "A page with one form.",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    state: "open",
    builtFrom: null,
    created: STAMP,
    by: "agent planner",
    stepSet: null,
    markedDone: null,
    reopened: null,
    branch: null,
  });
  const last = (await events(database)).at(-1);
  expect([last?.kind, last?.actor, last?.path, last?.project]).toEqual([
    "task-created",
    "agent planner",
    null,
    "storage",
  ]);
  expect(JSON.parse(new TextDecoder().decode(last?.body))).toEqual(created("k-000001"));
  expect(await tasks.tasks("storage")).toEqual([task]);
});
test("tasks_come_in_creation_order_whatever_changed_last", async () => {
  const { tasks } = await seeded();
  await tasks.change("storage", person("author"), {
    change: "step",
    id: "k-plan00",
    step: "build",
  });
  expect((await tasks.tasks("storage")).map((t) => [t.id, t.step])).toEqual([
    ["k-plan00", "build"],
    ["k-child0", ""],
  ]);
});
test("task_events_leave_the_tree_revision_alone", async () => {
  const { database, store, tasks } = await seeded();
  const before = (await store.trees())[0].rev;
  await tasks.change("storage", agent(), { change: "done", id: "k-child0" });
  expect((await store.trees())[0].rev).toBe(before);
  expect((await events(database)).length).toBeGreaterThan(Number(before));
});
test("refusals_record_nothing", async () => {
  const { database, tasks } = await seeded();
  const count = (await events(database)).length;
  const refused: readonly [TaskChange, typeof LodgeError][] = [
    [{ change: "done", id: "k-plan00" }, Conflict],
    [{ change: "done", id: "k-nosuch" }, NotFound],
    [created("k-000002", { parent: "k-child0" }), LodgeError],
    [created("k-plan00"), Conflict],
  ];
  for (const [change, kind] of refused)
    await expect(tasks.change("storage", agent(), change)).rejects.toThrow(kind);
  expect((await events(database)).length).toBe(count);
});
test("the_assignee_is_a_person_of_the_project", async () => {
  const { projects, tasks } = await seeded();
  await expect(
    tasks.change("storage", agent(), { change: "assigned", id: "k-child0", assignee: "bo" }),
  ).rejects.toThrow("bo is not a person of this project");
  await projects.addMember("storage", "bo", Role.MEMBER, person("author"));
  const task = await tasks.change("storage", agent(), {
    change: "assigned",
    id: "k-child0",
    assignee: "bo",
  });
  expect(task.assignee).toBe("bo");
});
test("an_unknown_project_is_not_found", async () => {
  const { tasks } = await seeded();
  await expect(tasks.tasks("other")).rejects.toThrow(NotFound);
  await expect(tasks.change("other", agent(), created("k-000001"))).rejects.toThrow(
    new NotFound("no project named other"),
  );
});
test("projects_keep_their_own_tasks", async () => {
  const { projects, tasks } = await seeded();
  await projects.create("other", "author");
  await tasks.change("other", agent(), created("k-plan00", { title: "Elsewhere" }));
  expect((await tasks.tasks("other")).map((t) => t.title)).toEqual(["Elsewhere"]);
  expect(await tasks.tasks("storage")).toHaveLength(2);
});
test("rebuild_replays_tasks", async () => {
  const { database, tasks } = await seeded();
  await tasks.change("storage", agent(), { change: "done", id: "k-child0" });
  await tasks.change("storage", person("author"), {
    change: "reopened",
    id: "k-child0",
    reason: "The form is missing.",
    where: "review",
    when: null,
  });
  const rows = () => database.db.selectFrom("tasks").selectAll().orderBy("id").execute();
  const before = await rows();
  expect(before).toHaveLength(2);
  await database.db
    .insertInto("tasks")
    .values({ project: "storage", id: "k-stray0", created: 999, body: new Uint8Array() })
    .execute();
  await rebuild(database);
  expect(await rows()).toEqual(before);
  expect((await tasks.tasks("storage")).map((t) => t.state)).toEqual(["open", "open"]);
});
test("an_artefact_a_task_is_built_from_must_exist_in_the_project", async () => {
  const { database, clock } = await setup();
  const asked: string[][] = [];
  const known = new Set(["a-000001"]);
  const tasks = new SqliteTasks(database, clock, async (project, id) => {
    asked.push([project, id]);
    return known.has(id);
  });
  const count = (await events(database)).length;
  await expect(
    tasks.change("storage", agent(), created("k-000001", { builtFrom: "a-222222" })),
  ).rejects.toThrow(new NotFound("no artefact named a-222222"));
  expect((await events(database)).length).toBe(count);
  await tasks.change("storage", agent(), created("k-000001", { builtFrom: "a-000001" }));
  await expect(
    tasks.change("storage", agent(), {
      change: "built-from",
      id: "k-000001",
      builtFrom: "a-222222",
    }),
  ).rejects.toThrow(new NotFound("no artefact named a-222222"));
  await tasks.change("storage", agent(), { change: "built-from", id: "k-000001", builtFrom: null });
  await tasks.change("storage", agent(), created("k-000002"));
  expect(asked).toEqual([
    ["storage", "a-222222"],
    ["storage", "a-000001"],
    ["storage", "a-222222"],
  ]);
});
test("the_port_refuses_an_agents_reopen", async () => {
  const { database, tasks } = await seeded();
  await tasks.change("storage", agent(), { change: "done", id: "k-child0" });
  const count = (await events(database)).length;
  await expect(
    tasks.change("storage", agent(), {
      change: "reopened",
      id: "k-child0",
      reason: "Why.",
      where: "chat",
      when: null,
    }),
  ).rejects.toThrow(Forbidden);
  expect((await events(database)).length).toBe(count);
});
test("a_sessions_task_change_names_the_session_in_its_event_and_not_in_the_task", async () => {
  const { database, tasks } = await seeded();
  const session = agent(null, { id: "r-run000", task: "k-plan00" });
  const task = await tasks.change("storage", session, {
    change: "step",
    id: "k-plan00",
    step: "b",
  });
  const last = (await events(database)).at(-1);
  expect(JSON.parse(new TextDecoder().decode(last?.body))).toEqual({
    change: "step",
    id: "k-plan00",
    step: "b",
    session: "r-run000",
  });
  const child = await tasks.change("storage", session, created("k-child1", { parent: "k-plan00" }));
  expect(Object.keys(child)).not.toContain("session");
  await rebuild(database);
  expect((await tasks.tasks("storage")).find((t) => t.id === "k-child1")).toEqual(child);
  expect(task.step).toBe("b");
});
