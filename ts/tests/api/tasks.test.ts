import { expect, test } from "bun:test";
import { handler, issueToken } from "#api";
import type { WorkflowStores } from "#app";
import type { Workflow } from "#core";
import { world } from "./world.ts";

async function call(
  w: Awaited<ReturnType<typeof world>>,
  operation: string,
  body: Record<string, unknown>,
) {
  const response = await w.fetch(w.request(operation, { project: "work", ...body }));
  return {
    status: response.status,
    answer: (await response.text().then(JSON.parse)) as Record<string, unknown>,
  };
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
  const artefact = async (name: string) => {
    const r = await call(w, "artefact-add", { task: plan.id, name, bytes: "" });
    return (r.answer["result"] as { artefact: { id: string } }).artefact.id;
  };
  const mock = await artefact("a.html"),
    second = await artefact("b.html");
  const child = await created(w, {
    title: "Draw the form",
    parent: plan.id,
    assignee: "ada",
    step: "mock",
    builtFrom: mock,
  });
  for (const [operation, body, field, value] of [
    ["task-assign", { assignee: null }, "assignee", null],
    ["task-step", { step: "build" }, "step", "build"],
    ["task-built-from", { builtFrom: second }, "builtFrom", second],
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
  expect(((await r.text().then(JSON.parse)) as { result: { state: string } }).result.state).toBe(
    "done",
  );
  const reopened = await w.asPerson("task-reopen", {
    project: "work",
    id: task.id,
    reason: "No.",
    where: "review of the page",
    when: null,
  });
  expect(
    ((await reopened.text().then(JSON.parse)) as { result: Record<string, unknown> }).result,
  ).toMatchObject({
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
    ((await missing.text().then(JSON.parse)) as { error: { kind: string } }).error.kind,
  ]).toEqual([404, "no-project"]);
  await w.database.close();
});
test("a_reopen_reason_is_the_persons_message_in_a_thread_about_the_task", async () => {
  const w = await world();
  const task = await created(w, { title: "Draw" });
  const sendBack = async (reason: string, when: string | null) => {
    expect((await call(w, "task-done", { id: task.id })).status).toBe(200);
    const r = await w.asPerson("task-reopen", {
      project: "work",
      id: task.id,
      reason,
      where: "review of the page",
      when,
    });
    expect(r.status, await r.clone().text()).toBe(200);
  };
  await sendBack("The form has no name field.", "2026-10-29 10:00");
  await sendBack("Still no name field.", null);
  const listed = await call(w, "threads", {});
  const items = (listed.answer["result"] as { items: { id: string; about: string }[] }).items;
  expect(items.map((t) => t.about)).toEqual([task.id]);
  const shown = await call(w, "thread", { ref: items[0]?.id });
  const messages = (
    shown.answer["result"] as {
      thread: { messages: { by: string; where: string | null; when: string; text: string }[] };
    }
  ).thread.messages;
  expect(messages.map((m) => [m.by, m.where, m.text])).toEqual([
    ["ada", "review of the page", "The form has no name field."],
    ["ada", "review of the page", "Still no name field."],
  ]);
  expect(messages[0]?.when).toBe("2026-10-29 10:00");
  await w.database.close();
});
test("task_step_on_a_project_following_a_workflow_answers_conflict", async () => {
  const w = await world();
  const made = await w.fetch(w.request("task-new", { project: "work", title: "Draw" }));
  const id = (await made.text().then(JSON.parse)).result.id as string;
  const stored = { project: "work", version: 1, text: "", by: "ada", at: "" };
  const workflows = {
    current: async () => ({ ...stored, workflow: {} as Workflow }),
    history: async () => [],
    set: async () => "already" as const,
  };
  const workflow = { workflows } as unknown as WorkflowStores;
  const r = await handler({ ...w.options, workflow })(
    w.request("task-step", { project: "work", id, step: "review" }),
  );
  expect(r.status).toBe(409);
  expect((await r.text().then(JSON.parse)).error.message).toBe(
    "this project follows a workflow: use lodge task back or a go",
  );
  await w.database.close();
});
