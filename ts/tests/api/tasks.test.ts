import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { world } from "./world.ts";

async function call(
  w: Awaited<ReturnType<typeof world>>,
  operation: string,
  body: Record<string, unknown>,
) {
  const response = await w.fetch(w.request(operation, { project: "work", ...body }));
  return { status: response.status, answer: (await response.json()) as Record<string, unknown> };
}
async function created(w: Awaited<ReturnType<typeof world>>, body: Record<string, unknown>) {
  const r = await call(w, "task-new", body);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as { id: string };
}

test("an_agent_creates_and_moves_a_task", async () => {
  const w = await world();
  const plan = await created(w, { title: "Build the page", kind: "plan", text: "One form." });
  expect(plan).toMatchObject({
    title: "Build the page",
    kind: "plan",
    text: "One form.",
    state: "open",
    by: "agent",
  });
  expect(plan.id).toMatch(/^k-[0-9a-z]{6}$/u);
  const child = await created(w, {
    title: "Draw the form",
    parent: plan.id,
    assignee: "ada",
    step: "mock",
    builtFrom: "a-000001",
  });
  for (const [operation, body, field, value] of [
    ["task-assign", { assignee: null }, "assignee", null],
    ["task-step", { step: "build" }, "step", "build"],
    ["task-built-from", { builtFrom: "a-000002" }, "builtFrom", "a-000002"],
    ["task-done", {}, "state", "done"],
  ] as const) {
    const r = await call(w, operation, { id: child.id, ...body });
    expect(r.status, JSON.stringify(r.answer)).toBe(200);
    expect((r.answer["result"] as Record<string, unknown>)[field]).toBe(value);
  }
  await w.database.close();
});
test("show_and_list_answer_children_inside_their_plan", async () => {
  const w = await world();
  const plan = await created(w, { title: "Plan", kind: "plan" });
  const child = await created(w, { title: "Child", parent: plan.id });
  const lone = await created(w, { title: "Lone" });
  const shown = await call(w, "task-show", { id: plan.id });
  expect(shown.answer).toEqual({ result: { task: plan, children: [child] } });
  const listed = await call(w, "task-list", {});
  expect(listed.answer).toEqual({
    result: {
      items: [
        { task: plan, children: [child] },
        { task: lone, children: [] },
      ],
    },
  });
  await w.database.close();
});
test("the_signed_in_person_moves_tasks_too", async () => {
  const w = await world();
  const task = await created(w, { title: "Draw" });
  const r = await w.asPerson("task-done", { project: "work", id: task.id });
  expect(r.status).toBe(200);
  expect(((await r.json()) as { result: { state: string } }).result.state).toBe("done");
  const reopened = await w.asPerson("task-reopen", {
    project: "work",
    id: task.id,
    reason: "No.",
    where: "review of the page",
    when: null,
  });
  expect(((await reopened.json()) as { result: Record<string, unknown> }).result).toMatchObject({
    by: "agent",
    state: "open",
    markedDone: { by: "ada" },
    reopened: { by: "ada", reason: "No.", where: "review of the page", when: null },
  });
  await w.database.close();
});
test("an_agent_token_cannot_send_a_task_back", async () => {
  const w = await world();
  const task = await created(w, { title: "Draw" });
  await call(w, "task-done", { id: task.id });
  expect(await call(w, "task-reopen", { id: task.id, reason: "No.", where: "chat" })).toEqual({
    status: 403,
    answer: {
      error: {
        kind: "forbidden",
        message: "only a person sends a task back; an agent token cannot reopen a task",
      },
    },
  });
  await w.database.close();
});
test.each([
  ["task-new", { title: "" }, 400, "usage", "a task's title must be one line of text"],
  ["task-new", { title: "x", kind: "epic" }, 400, "usage", "task-new: kind must be plan or task"],
  ["task-new", { title: "x", colour: "red" }, 400, "usage", "task-new: unknown field colour"],
  ["task-new", { title: "x", assignee: "bo" }, 400, "usage", "bo is not a person of this project"],
  ["task-new", { title: "x", parent: "k-nosuch" }, 404, "not-found", "no task named k-nosuch"],
  ["task-show", { id: "k-nosuch" }, 404, "not-found", "no task named k-nosuch"],
  ["task-show", {}, 400, "usage", "task-show: id must be a string"],
  ["task-step", { id: "k-nosuch", step: 3 }, 400, "usage", "task-step: step must be a string"],
  ["task-done", { id: "k-nosuch" }, 404, "not-found", "no task named k-nosuch"],
  ["task-reopen", { id: "k-nosuch" }, 400, "usage", "task-reopen: reason must be a string"],
  [
    "task-built-from",
    { id: "k-nosuch", builtFrom: 1 },
    400,
    "usage",
    "task-built-from: builtFrom must be a string or null",
  ],
] as const)("refusals_answer_their_kind %s %p", async (operation, body, status, kind, message) => {
  const w = await world();
  const r = await call(w, operation, body);
  expect(r).toEqual({ status, answer: { error: { kind, message } } });
  await w.database.close();
});
test("a_conflict_answers_409", async () => {
  const w = await world();
  const task = await created(w, { title: "Draw" });
  await call(w, "task-done", { id: task.id });
  expect(await call(w, "task-done", { id: task.id })).toEqual({
    status: 409,
    answer: { error: { kind: "conflict", message: `${task.id} is done already` } },
  });
  await w.database.close();
});
test("tasks_need_the_project_and_its_token", async () => {
  const w = await world();
  const r = await w.fetch(w.request("task-list", { project: "other" }));
  expect(r.status).toBe(403);
  const other = await issueToken(w.options, "other", "test", null);
  const missing = await w.fetch(w.request("task-list", { project: "other" }, other.secret));
  expect([
    missing.status,
    ((await missing.json()) as { error: { kind: string } }).error.kind,
  ]).toEqual([404, "no-project"]);
  await w.database.close();
});
