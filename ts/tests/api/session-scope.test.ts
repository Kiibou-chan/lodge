import { expect, test } from "bun:test";
import { rebuild } from "#store";
import { world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;
async function as(w: World, operation: string, body: Record<string, unknown>, secret: string) {
  const r = await w.fetch(w.request(operation, { project: "work", ...body }, secret));
  return { status: r.status, answer: (await r.json()) as Record<string, unknown> };
}
async function ok(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await as(w, operation, body, secret ?? w.issued.secret);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as Record<string, unknown>;
}
async function start(w: World, task: string) {
  const r = await ok(w, "session-start", { task, agent: "claude-code" });
  return { id: (r["session"] as { id: string }).id, token: r["token"] as string };
}
async function newTask(w: World, title: string, extra: Record<string, unknown> = {}) {
  return (await ok(w, "task-new", { title, ...extra }))["id"] as string;
}
const question = (ref: string) => ({ ref, raises: "question", by: "agent", text: "Why?" });
async function opened(w: World, ref: string, secret?: string) {
  return ((await ok(w, "ask", question(ref), secret))["ids"] as string[])[0] ?? "";
}
const refused = (session: string, task: string) => ({
  status: 403,
  answer: {
    error: {
      kind: "forbidden",
      message: `session ${session} writes threads only about its task ${task}, the tasks it created under it, their artefacts, and itself`,
    },
  },
});

test("a_session_asks_about_its_task_its_children_and_itself_only", async () => {
  const w = await world();
  const k = await newTask(w, "Plan", { kind: "plan" });
  const other = await newTask(w, "Other");
  const theirs = await newTask(w, "Theirs", { parent: k });
  const s = await start(w, k);
  const t = await start(w, other);
  const mine = (await ok(w, "task-new", { title: "Mine", parent: k }, s.token))["id"] as string;
  for (const ref of [k, mine, s.id]) await opened(w, ref, s.token);
  for (const ref of [other, theirs, t.id])
    expect(await as(w, "ask", question(ref), s.token)).toEqual(refused(s.id, k));
  expect(await as(w, "task-step", { id: theirs, step: "x" }, s.token)).toMatchObject({
    status: 403,
  });
  for (const ref of [other, theirs, t.id]) await opened(w, ref);
  await w.database.close();
});
test("a_session_replies_to_and_closes_threads_about_its_own_work_only", async () => {
  const w = await world();
  const k = await newTask(w, "Draw");
  const other = await newTask(w, "Other");
  const s = await start(w, k);
  const t = await start(w, other);
  const reply = (thread: string) => ({ thread, by: "agent", text: "Because." });
  for (const ref of [other, t.id]) {
    const thread = await opened(w, ref);
    expect(await as(w, "reply", reply(thread), s.token)).toEqual(refused(s.id, k));
    expect(await as(w, "close", reply(thread), s.token)).toEqual(refused(s.id, k));
    await ok(w, "reply", reply(thread));
  }
  const own = await opened(w, k);
  await ok(w, "reply", reply(own), s.token);
  await ok(w, "close", reply(own), s.token);
  await w.database.close();
});
test("concurrent_heartbeats_leave_one_event", async () => {
  const w = await world();
  const k = await newTask(w, "Draw");
  const s = await start(w, k);
  const all = await Promise.all(
    Array.from({ length: 60 }, () => as(w, "session-heartbeat", { session: s.id }, s.token)),
  );
  expect(all.every((r) => r.status === 200)).toBe(true);
  const kinds = await w.database.db.selectFrom("events").select("kind").execute();
  expect(kinds.filter((e) => e.kind === "run-reported")).toHaveLength(1);
  await w.database.close();
});
test("rebuild_equals_live_over_a_full_lifecycle", async () => {
  const w = await world();
  const k = await newTask(w, "Draw", { kind: "plan" });
  const s = await start(w, k);
  const t = await start(w, k);
  await ok(w, "session-steps", { session: s.id, steps: [{ text: "a", state: "done" }] }, s.token);
  await ok(w, "session-status", { session: s.id, status: "running" }, s.token);
  await ok(w, "session-heartbeat", { session: s.id }, s.token);
  const usage = { m: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } };
  await ok(w, "session-usage", { session: s.id, claudeSession: "c1", usage }, s.token);
  await ok(w, "session-usage", { session: s.id, claudeSession: "c1", usage: "unknown" }, s.token);
  await ok(w, "session-usage", { session: s.id, claudeSession: null, usage }, s.token);
  await ok(w, "task-new", { title: "Child", parent: k }, s.token);
  await ok(w, "session-end", { session: s.id }, s.token);
  await ok(w, "session-status", { session: t.id, status: "x" });
  const snapshot = async () => ({
    runs: await w.database.db.selectFrom("runs").selectAll().orderBy("id").execute(),
    tasks: await w.database.db.selectFrom("tasks").selectAll().orderBy("id").execute(),
    tokens: await w.database.db.selectFrom("tokens").selectAll().orderBy("id").execute(),
    heads: await w.database.db.selectFrom("heads").selectAll().execute(),
  });
  const live = await snapshot();
  await rebuild(w.database);
  expect(await snapshot()).toEqual(live);
  await w.database.close();
});
const bytes = Buffer.from([1, 2, 3]).toString("base64");
async function upload(w: World, task: string, secret?: string) {
  const added = await ok(w, "artefact-add", { task, name: "page.html", bytes }, secret);
  return (added["artefact"] as { id: string }).id;
}
test("a_session_uploads_to_its_task_and_the_tasks_it_created_only", async () => {
  const w = await world();
  const k = await newTask(w, "Plan", { kind: "plan" });
  const other = await newTask(w, "Other");
  const theirs = await newTask(w, "Theirs", { parent: k });
  const s = await start(w, k);
  const mine = (await ok(w, "task-new", { title: "Mine", parent: k }, s.token))["id"] as string;
  for (const task of [k, mine]) await upload(w, task, s.token);
  for (const task of [other, theirs])
    expect(await as(w, "artefact-add", { task, name: "page.html", bytes }, s.token)).toEqual({
      status: 403,
      answer: {
        error: {
          kind: "forbidden",
          message: `session ${s.id} uploads only to its task ${k} and the tasks it created under it, not to ${task}`,
        },
      },
    });
  for (const task of [other, theirs]) await upload(w, task);
  await w.database.close();
});
test("a_session_writes_threads_about_the_artefacts_of_its_own_work_only", async () => {
  const w = await world();
  const k = await newTask(w, "Draw");
  const other = await newTask(w, "Other");
  const s = await start(w, k);
  const own = await upload(w, k, s.token);
  const foreign = await upload(w, other);
  const reply = (thread: string) => ({ thread, by: "agent", text: "Because." });
  const thread = await opened(w, own, s.token);
  await ok(w, "reply", reply(thread), s.token);
  await ok(w, "close", reply(thread), s.token);
  expect(await as(w, "ask", question(foreign), s.token)).toEqual(refused(s.id, k));
  const theirs = await opened(w, foreign);
  expect(await as(w, "reply", reply(theirs), s.token)).toEqual(refused(s.id, k));
  expect(await as(w, "close", reply(theirs), s.token)).toEqual(refused(s.id, k));
  await w.database.close();
});
