import { expect, test } from "bun:test";
import { issueToken } from "#api";
import { doc, draft } from "./person-fixtures.ts";
import { world } from "./world.ts";

const narrowing = (id: string) =>
  doc(
    `kind: decision\ntitle: Keep transcripts for a year\nscope: process\ndecided_by: coordinator\nnarrows: [${id}]`,
    "A year is enough.\n\n## Reasoning\n\nSpace.",
  );
async function body(response: Promise<Response>) {
  return (await response).text().then(JSON.parse);
}
async function fill(w: Awaited<ReturnType<typeof world>>, project: string, secret: string) {
  const asAgent = (op: string, b: Record<string, unknown>) =>
    body(w.fetch(w.request(op, { project, ...b }, secret)));
  const own = (await body(w.asPerson("add", { project, drafts: [["own.md", draft()]] }))).result;
  const flagged = (await asAgent("add", { drafts: [["n.md", narrowing(own.ids[0])]] })).result;
  const held = (await asAgent("add", { drafts: [["held.md", draft()]] })).result;
  const asked = (
    await asAgent("ask", { ref: own.ids[0], raises: "question", by: "builder", text: "Why?" })
  ).result;
  return { decision: own.ids[0], flagged: flagged.ids[0], held: held.held, thread: asked.ids[0] };
}
async function filled() {
  const w = await world();
  await w.createProject("home", {});
  await w.projects.create("elsewhere", "bea");
  const home = await issueToken(w.options, "home", "test", null),
    elsewhere = await issueToken(w.options, "elsewhere", "test", null);
  const work = await fill(w, "work", w.issued.secret);
  const homeIds = await fill(w, "home", home.secret);
  const there = (op: string, b: Record<string, unknown>) =>
    body(w.fetch(w.request(op, { project: "elsewhere", ...b }, elsewhere.secret)));
  const added = (await there("add", { drafts: [["d.md", draft("coordinator")]] })).result;
  await there("ask", { ref: added.ids[0], raises: "question", by: "builder", text: "Why?" });
  return { w, work, home: homeIds, elsewhere };
}

test("waiting_across_spans_the_person's_projects_with_each_kind", async () => {
  const { w, work, home } = await filled();
  const answer = await body(w.asPerson("waiting-across"));
  const items: { project: string; kind: string; [key: string]: unknown }[] = answer.result;
  const seen = items.map((i) => [i.project, i.kind, i["held"] ?? i["decision"] ?? i["thread"]]);
  for (const [project, ids] of [
    ["work", work],
    ["home", home],
  ] as const) {
    expect(seen).toContainEqual([project, "held draft", ids.held]);
    expect(seen).toContainEqual([project, "decision to confirm", ids.flagged]);
    expect(seen).toContainEqual([project, "thread", ids.thread]);
  }
  expect(items).toHaveLength(6);
  const thread = items.find((i) => i["thread"] === work.thread);
  expect(thread).toMatchObject({
    question: "Why?",
    options: [],
    about: { id: work.decision, title: "Keep transcripts" },
    by: "builder",
    answers: [{ operation: "reply", fields: { project: "work", thread: work.thread } }],
  });
  await w.database.close();
});
test("waiting_across_leaves_out_a_project_the_person_is_not_a_member_of", async () => {
  const { w, elsewhere } = await filled();
  const theirs = await body(
    w.fetch(w.request("threads", { project: "elsewhere" }, elsewhere.secret)),
  );
  expect(theirs.result.items).toHaveLength(1);
  const answer = await body(w.asPerson("waiting-across"));
  expect(answer.result.filter((i: { project: string }) => i.project === "elsewhere")).toEqual([]);
  await w.database.close();
});
test("waiting_across_refuses_an_agent_token", async () => {
  const w = await world();
  const r = await w.fetch(w.request("waiting-across"));
  expect(r.status).toBe(403);
  expect(await r.json()).toEqual({
    error: { kind: "forbidden", message: "only the signed-in person may waiting-across" },
  });
  await w.database.close();
});
test("waiting_across_lists_work_item_threads_and_session_questions_of_the_persons_projects", async () => {
  const w = await world();
  await w.projects.create("elsewhere", "bea");
  const elsewhere = await issueToken(w.options, "elsewhere", "test", null);
  const call = async (project: string, op: string, b: Record<string, unknown>, secret: string) =>
    (await body(w.fetch(w.request(op, { project, ...b }, secret)))).result;
  const opened = async (project: string, secret: string) => {
    const task = (await call(project, "task-new", { title: "Draw the form" }, secret)).id;
    await call(project, "task-step", { id: task, step: "sketch" }, secret);
    const session = await call(project, "session-start", { task, agent: "claude-code" }, secret);
    const asked = await call(
      project,
      "session-ask",
      { by: "planner", text: "One column or two?", options: ["One", "Two"] },
      session.token,
    );
    return { task, session: session.session.id, thread: asked.ids[0] };
  };
  const mine = await opened("work", w.issued.secret);
  const theirs = await opened("elsewhere", elsewhere.secret);
  const plain = (
    await call(
      "work",
      "ask",
      { ref: mine.task, raises: "doubt", by: "builder", text: "Is it one page?" },
      w.issued.secret,
    )
  ).ids[0];
  const held = (
    await call(
      "work",
      "reply",
      { thread: mine.thread, by: "ada", where: "chat", text: "Two." },
      w.issued.secret,
    )
  ).held;
  const items: Record<string, unknown>[] = (await body(w.asPerson("waiting-across"))).result;
  const task = { id: mine.task, title: "Draw the form", step: "sketch" };
  const about = { id: mine.task, title: "Draw the form" };
  expect(items.find((i) => i["thread"] === mine.thread)).toMatchObject({
    project: "work",
    kind: "thread",
    question: "One column or two?",
    options: ["One", "Two"],
    about,
    task,
    session: mine.session,
    by: "planner",
  });
  expect(items.find((i) => i["thread"] === plain)).toMatchObject({
    question: "Is it one page?",
    options: [],
    about,
    task,
    session: null,
  });
  expect(items.find((i) => i["held"] === held)).toMatchObject({
    kind: "held draft",
    question: "Two.",
    about,
    task,
    options: ["One", "Two"],
  });
  expect(theirs.thread).toMatch(/^q-/u);
  expect(items.filter((i) => i["project"] === "elsewhere")).toEqual([]);
  await w.database.close();
});

test("waiting_across_keeps_a_session_question_and_its_options_once_an_agent_replies", async () => {
  const w = await world();
  const call = async (op: string, b: Record<string, unknown>, secret = w.issued.secret) =>
    (await body(w.fetch(w.request(op, { project: "work", ...b }, secret)))).result;
  const task = (await call("task-new", { title: "Draw the form" })).id;
  const session = await call("session-start", { task, agent: "claude-code" });
  const asked = await call(
    "session-ask",
    { by: "planner", text: "One column or two?", options: ["One", "Two"] },
    session.token,
  );
  const thread = asked.ids[0];
  await call("reply", { thread, by: "builder", text: "I would take two." });
  const items: Record<string, unknown>[] = (await body(w.asPerson("waiting-across"))).result;
  expect(items.find((i) => i["thread"] === thread)).toMatchObject({
    question: "One column or two?",
    options: ["One", "Two"],
    by: "builder",
  });
  await w.database.close();
});
