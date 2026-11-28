import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;
async function as(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await w.fetch(w.request(operation, { project: "work", ...body }, secret));
  return { status: r.status, answer: (await r.json()) as Record<string, unknown> };
}
async function ok(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await as(w, operation, body, secret);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as Record<string, unknown>;
}
async function ready() {
  const w = await world();
  const task = (await ok(w, "task-new", { title: "Draw the page", step: "sketch" }))[
    "id"
  ] as string;
  const other = (await ok(w, "task-new", { title: "Another" }))["id"] as string;
  await ok(w, "artefact-add", { task, name: "page.html", kind: "mock", bytes: "aGk=" });
  await ok(w, "ask", { ref: task, raises: "question", by: "coordinator", text: "Which?" });
  const started = await ok(w, "session-start", { task, agent: "claude-code" });
  const session = {
    id: (started["session"] as { id: string }).id,
    token: started["token"] as string,
  };
  return { w, task, other, session };
}

test("the_brief_operation_answers_the_tasks_brief_to_a_project_token", async () => {
  const { w, task, session } = await ready();
  const brief = await ok(w, "brief", { task });
  expect(brief).toMatchObject({
    task: { id: task, title: "Draw the page", step: "sketch" },
    parent: null,
    children: [],
    artefacts: [{ name: "page.html", kind: "mock", versions: 1 }],
    decisions: [],
    sessions: [{ id: session.id, agent: "claude-code" }],
    unread: [],
  });
  expect((brief["threads"] as { about: string }[]).map((t) => t.about)).toEqual([task]);
  await w.database.close();
});
test("a_sessions_question_is_among_the_briefs_open_threads", async () => {
  const { w, task, session } = await ready();
  const asked = await ok(
    w,
    "session-ask",
    { by: "planner", text: "Which layout?", options: ["One", "Two"] },
    session.token,
  );
  const threads = (await ok(w, "brief", { task }))["threads"] as { id: string; about: string }[];
  expect(threads.map((t) => t.about)).toEqual([task, task]);
  expect(threads.map((t) => t.id)).toContain((asked["ids"] as string[])[0] ?? "");
  await w.database.close();
});
test("a_person_reads_a_brief", async () => {
  const { w, task } = await ready();
  const r = await w.asPerson("brief", { project: "work", task });
  expect(r.status).toBe(200);
  expect(((await r.json()) as { result: { task: { id: string } } }).result.task.id).toBe(task);
  await w.database.close();
});
test("a_session_reads_its_own_tasks_brief_and_is_refused_another", async () => {
  const { w, task, other, session } = await ready();
  expect(((await ok(w, "brief", { task }, session.token))["task"] as { id: string }).id).toBe(task);
  expect(await as(w, "brief", { task: other }, session.token)).toEqual({
    status: 403,
    answer: {
      error: {
        kind: "forbidden",
        message: `session ${session.id} reads the brief of its task ${task} and the tasks it created under it only, not of ${other}`,
      },
    },
  });
  await w.database.close();
});
test("another_projects_task_is_unreachable", async () => {
  const { w, task } = await ready();
  await w.createProject("elsewhere", {});
  const theirs = await issueToken(w.options, "elsewhere", "theirs", null);
  expect((await as(w, "brief", { task }, theirs.secret)).status).toBe(403);
  const r = await w.fetch(w.request("brief", { project: "elsewhere", task }, theirs.secret));
  expect(r.status).toBe(404);
  expect((await as(w, "brief", { task: "k-zzzzzz" })).status).toBe(404);
  await w.database.close();
});
