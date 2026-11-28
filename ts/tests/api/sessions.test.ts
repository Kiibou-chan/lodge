import { expect, test } from "bun:test";
import { world } from "./world.ts";

type World = Awaited<ReturnType<typeof world>>;
async function answer(response: Response) {
  return { status: response.status, answer: (await response.json()) as Record<string, unknown> };
}
async function as(w: World, operation: string, body: Record<string, unknown>, secret: string) {
  return answer(await w.fetch(w.request(operation, { project: "work", ...body }, secret)));
}
function call(w: World, operation: string, body: Record<string, unknown>) {
  return as(w, operation, body, w.issued.secret);
}
async function ok(w: World, operation: string, body: Record<string, unknown>, secret?: string) {
  const r = await as(w, operation, body, secret ?? w.issued.secret);
  expect(r.status, JSON.stringify(r.answer)).toBe(200);
  return r.answer["result"] as Record<string, unknown>;
}
async function task(w: World, body: Record<string, unknown>) {
  return (await ok(w, "task-new", body))["id"] as string;
}
async function started(w: World, taskId: string) {
  const r = await w.asPerson("session-start", {
    project: "work",
    task: taskId,
    agent: "claude-code",
  });
  const a = (await r.json()) as { result: { session: { id: string }; token: string } };
  expect(r.status, JSON.stringify(a)).toBe(200);
  return { id: a.result.session.id, token: a.result.token, session: a.result.session };
}
const refusal = (status: number, kind: string, message: string) => ({
  status,
  answer: { error: { kind, message } },
});

test("the_person_starts_a_session_and_its_token_is_shown_once", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const s = await started(w, k);
  expect(s.id).toMatch(/^r-[0-9a-z]{6}$/u);
  expect(s.token).toMatch(/^lodge_/u);
  expect(s.session).toMatchObject({ task: k, agent: "claude-code", by: "ada", ended: null });
  expect(JSON.stringify(s.session)).not.toContain(s.token);
  const shown = await ok(w, "session-show", { session: s.id });
  expect(JSON.stringify(shown)).not.toContain(s.token);
  const tokens = (await (await w.asPerson("tokens")).json()) as { result: { session: unknown }[] };
  expect(tokens.result.map((t) => t.session)).toEqual([null, { id: s.id, task: k }]);
  await w.database.close();
});
test("a_project_token_starts_a_session_and_a_session_token_may_not", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const r = await ok(w, "session-start", { task: k, agent: "codex" });
  const s = { id: (r["session"] as { id: string }).id, token: r["token"] as string };
  expect(r["session"]).toMatchObject({ by: "agent", task: k });
  expect(await as(w, "session-start", { task: k, agent: "codex" }, s.token)).toEqual(
    refusal(403, "forbidden", "a session token may not start a session"),
  );
  expect(
    (await ok(w, "session-status", { session: s.id, status: "running" }, s.token))["status"],
  ).toBe("running");
  expect(await as(w, "token-issue", { label: "x", role: null }, s.token)).toMatchObject({
    status: 403,
  });
  await w.database.close();
});
test("revoking_a_project_token_revokes_the_session_tokens_it_minted", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const r = await ok(w, "session-start", { task: k, agent: "codex" });
  const byPerson = await started(w, k);
  const s = { id: (r["session"] as { id: string }).id, token: r["token"] as string };
  const tokens = async () =>
    (await (await w.asPerson("tokens")).json()) as {
      result: { id: string; mintedBy: string | null; revoked: string | null }[];
    };
  const [project, minted, personal] = (await tokens()).result;
  expect([minted?.mintedBy, personal?.mintedBy]).toEqual([project?.id, null]);
  expect((await w.asPerson("token-revoke", { id: project?.id })).status).toBe(200);
  expect(await as(w, "session-status", { session: s.id, status: "x" }, s.token)).toEqual(
    refusal(401, "unauthorised", "the agent token is not known or was revoked"),
  );
  expect((await tokens()).result.map((t) => t.revoked === null)).toEqual([false, false, true]);
  await ok(w, "session-status", { session: byPerson.id, status: "x" }, byPerson.token);
  await w.database.close();
});
test("a_session_reports_on_itself_and_its_reports_are_shown", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const s = await started(w, k);
  await ok(
    w,
    "session-steps",
    { session: s.id, steps: [{ text: "Mock", state: "done", commit: "abc1234", into: "main" }] },
    s.token,
  );
  await ok(w, "session-status", { session: s.id, status: "stopped" }, s.token);
  await ok(w, "session-heartbeat", { session: s.id }, s.token);
  const usage = { "claude-x": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } };
  await ok(w, "session-usage", { session: s.id, claudeSession: "c-1", usage }, s.token);
  await ok(w, "session-usage", { session: s.id, claudeSession: "c-2", usage: "unknown" }, s.token);
  const shown = await ok(w, "session-show", { session: s.id }, s.token);
  expect(shown).toMatchObject({
    steps: [{ text: "Mock", state: "done", commit: "abc1234", into: "main" }],
    status: "stopped",
    usage: [
      { claudeSession: "c-1", usage },
      { claudeSession: "c-2", usage: "unknown" },
    ],
  });
  expect(shown["heartbeat"]).not.toBeNull();
  expect(await ok(w, "session-list", { task: k })).toEqual([shown] as never);
  await w.database.close();
});
test("a_session_token_is_refused_on_another_task_session_and_project_and_after_end", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const other = await task(w, { title: "Other" });
  const s = await started(w, k);
  const t = await started(w, other);
  expect(await as(w, "task-step", { id: other, step: "x" }, s.token)).toEqual(
    refusal(
      403,
      "forbidden",
      `a session token writes only to its task ${k} and the tasks under it`,
    ),
  );
  expect(await as(w, "session-status", { session: t.id, status: "x" }, s.token)).toEqual(
    refusal(403, "forbidden", `this token reports on session ${s.id} only`),
  );
  await w.createProject("elsewhere", {});
  const elsewhere = await answer(
    await w.fetch(
      w.request("session-status", { project: "elsewhere", session: s.id, status: "x" }, s.token),
    ),
  );
  expect(elsewhere).toEqual(refusal(403, "forbidden", "this agent token is for project work"));
  expect((await ok(w, "task-step", { id: k, step: "mine" }, s.token))["step"]).toBe("mine");
  await ok(w, "session-end", { session: s.id }, s.token);
  expect(await as(w, "session-status", { session: s.id, status: "x" }, s.token)).toEqual(
    refusal(401, "unauthorised", "the agent token is not known or was revoked"),
  );
  await w.database.close();
});
test("a_project_token_reports_on_a_live_session_and_not_an_ended_one", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const s = await started(w, k);
  expect((await ok(w, "session-status", { session: s.id, status: "running" }))["status"]).toBe(
    "running",
  );
  await ok(w, "session-end", { session: s.id });
  expect(await call(w, "session-status", { session: s.id, status: "x" })).toEqual(
    refusal(409, "conflict", `session ${s.id} has ended`),
  );
  expect(await call(w, "session-status", { session: "r-nosuch", status: "x" })).toEqual(
    refusal(404, "not-found", "no session named r-nosuch"),
  );
  await w.database.close();
});
test("a_planner_session_creates_a_child_under_its_own_plan_and_not_under_another", async () => {
  const w = await world();
  const plan = await task(w, { title: "Plan", kind: "plan" });
  const other = await task(w, { title: "Other plan", kind: "plan" });
  const s = await started(w, plan);
  const child = await ok(w, "task-new", { title: "Child", parent: plan }, s.token);
  expect(child["parent"]).toBe(plan);
  expect((await ok(w, "task-done", { id: child["id"] }, s.token))["state"]).toBe("done");
  expect(await as(w, "task-new", { title: "Stray", parent: other }, s.token)).toMatchObject({
    status: 403,
  });
  await w.database.close();
});
test("sixty_heartbeats_in_a_minute_leave_one_event", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const s = await started(w, k);
  const count = async () =>
    (await w.database.db.selectFrom("events").select("kind").execute()).filter(
      (e) => e.kind === "run-reported",
    ).length;
  for (let i = 0; i < 60; i++) {
    const r = await ok(w, "session-heartbeat", { session: s.id }, s.token);
    expect(r["id"]).toBe(s.id);
    await w.clock.sleep(0.9);
  }
  expect(await count()).toBe(1);
  await w.clock.sleep(10);
  await ok(w, "session-heartbeat", { session: s.id }, s.token);
  expect(await count()).toBe(2);
  await w.database.close();
});
test("a_session_token_acts_as_an_agent_for_records", async () => {
  const w = await world();
  const k = await task(w, { title: "Draw" });
  const s = await started(w, k);
  expect(await ok(w, "mint", { prefix: "d" }, s.token)).toMatch(/^d-/u);
  await w.database.close();
});
test.each([
  [
    "session-start",
    { task: "k-nosuch", agent: "codex" },
    404,
    "not-found",
    "no task named k-nosuch",
  ],
  [
    "session-start",
    { task: "k-x", agent: "codex", command: "sh" },
    400,
    "usage",
    "session-start: unknown field command",
  ],
  [
    "session-steps",
    { session: "r-x", steps: "one" },
    400,
    "usage",
    "session-steps: steps must be a list of { text, state, commit?, into? }",
  ],
  [
    "session-steps",
    { session: "r-x", steps: [{ text: 1, state: "a" }] },
    400,
    "usage",
    "session-steps: steps must be a list of { text, state, commit?, into? }",
  ],
  [
    "session-usage",
    { session: "r-x", usage: "lots" },
    400,
    "usage",
    'session-usage: usage must be "unknown" or token counts by model',
  ],
  [
    "session-usage",
    { session: "r-x", usage: { m: { input: 1 } } },
    400,
    "usage",
    'session-usage: usage must be "unknown" or token counts by model',
  ],
  ["session-status", { session: "r-x" }, 400, "usage", "session-status: status must be a string"],
  [
    "session-end",
    { session: "r-x", colour: "red" },
    400,
    "usage",
    "session-end: unknown field colour",
  ],
] as const)(
  "session_refusals_answer_their_kind %s %#",
  async (operation, body, status, kind, message) => {
    const w = await world();
    const r =
      operation === "session-start"
        ? await answer(await w.asPerson(operation, { project: "work", ...body }))
        : await call(w, operation, body);
    expect(r).toEqual(refusal(status, kind, message));
    await w.database.close();
  },
);
