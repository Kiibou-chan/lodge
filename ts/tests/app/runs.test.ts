import { expect, test } from "bun:test";
import {
  type Actor,
  type AgentToken,
  actorText,
  agent,
  Conflict,
  Forbidden,
  heartbeatDue,
  LodgeError,
  mayRecordSession,
  NotFound,
  ownTask,
  ProjectRuns,
  ProjectTasks,
  person,
} from "#app";
import type { Task } from "#core";
import { CountingIds, FixedClock } from "./fakes.ts";
import { MemoryRuns } from "./run-fakes.ts";
import { at } from "./step-world.ts";
import { MemoryTasks } from "./task-fakes.ts";

const SESSION = { id: "r-aaaaaa", task: "k-111111" };
function credential(
  session: string,
  task: string,
): {
  token: AgentToken;
  hash: string;
  secret: string;
} {
  return {
    token: {
      id: "t-aaaaaa",
      project: "work",
      role: null,
      label: `session ${session}`,
      issued: "2026-10-29T09:30:00+01:00",
      revoked: null,
      session: { id: session, task },
      mintedBy: null,
    },
    hash: "hash",
    secret: "lodge_secret",
  };
}
async function setup(actor: Actor = person("ada")) {
  const taskPort = new MemoryTasks(),
    port = new MemoryRuns(),
    clock = new FixedClock();
  const plan = await new ProjectTasks(taskPort, new CountingIds(1), "work", agent()).create({
    title: "Plan",
    kind: "plan",
  });
  const runs = (as: Actor) =>
    new ProjectRuns(port, taskPort, new CountingIds(9), clock, "work", as);
  return { taskPort, port, clock, plan, runs, service: runs(actor) };
}

test("an_agent_carries_its_session_and_its_text_stays_the_same", () => {
  expect(agent("planner", SESSION)).toEqual({ kind: "agent", role: "planner", session: SESSION });
  expect(agent()).toEqual({ kind: "agent", role: null, session: null });
  expect(actorText(agent("planner", SESSION))).toBe("agent planner");
});
test("own_task_is_the_sessions_task_and_the_children_it_created_for_a_session_and_any_task_otherwise", () => {
  const task = (id: string, parent: string | null) => ({ id, parent }) as Task;
  const session = agent(null, SESSION);
  expect(ownTask(session, task("k-111111", null), null)).toBe(true);
  expect(ownTask(session, task("k-222222", "k-111111"), SESSION.id)).toBe(true);
  expect(ownTask(session, task("k-222222", "k-111111"), null)).toBe(false);
  expect(ownTask(session, task("k-222222", "k-111111"), "r-bbbbbb")).toBe(false);
  expect(ownTask(session, task("k-222222", null), SESSION.id)).toBe(false);
  expect(ownTask(session, task("k-333333", "k-222222"), SESSION.id)).toBe(false);
  expect(ownTask(agent(), task("k-222222", null), null)).toBe(true);
  expect(ownTask(person("ada"), task("k-222222", null), null)).toBe(true);
});
test("may_record_session_answers_a_person_and_a_project_token_and_not_a_session", () => {
  const task = { id: "k-111111", parent: null } as Task;
  expect(mayRecordSession(person("ada"), task, "claude-code")).toBe(true);
  expect(mayRecordSession(agent(), task, "claude-code")).toBe(true);
  expect(mayRecordSession(agent("planner", SESSION), task, "codex")).toBe(false);
});
test("a_heartbeat_is_due_a_minute_after_the_last", () => {
  const run = { heartbeatMs: null } as never;
  expect(heartbeatDue(run, 5)).toBe(true);
  expect(heartbeatDue({ heartbeatMs: 1000 } as never, 60_999)).toBe(false);
  expect(heartbeatDue({ heartbeatMs: 1000 } as never, 61_000)).toBe(true);
});
test("a_person_starts_a_session_and_gets_its_token_once", async () => {
  const { port, plan, service } = await setup();
  const started = await service.start(plan.id, "claude-code", credential);
  expect(started.token).toBe("lodge_secret");
  expect(started.session).toMatchObject({
    id: "r-999999",
    task: plan.id,
    agent: "claude-code",
    token: "t-aaaaaa",
    by: "ada",
    status: null,
    steps: [],
    heartbeat: null,
    usage: [],
    ended: null,
  });
  expect(port.tokens.map((t) => t.token.session)).toEqual([{ id: "r-999999", task: plan.id }]);
});
test("a_project_token_starts_a_session_and_a_session_may_not", async () => {
  const { plan, runs, port } = await setup();
  await expect(runs(agent("planner", SESSION)).start(plan.id, "codex", credential)).rejects.toThrow(
    new Forbidden("a session token may not start a session"),
  );
  expect(port.changes).toEqual([]);
  expect((await runs(agent()).start(plan.id, "codex", credential)).session.by).toBe("agent");
});
test("a_session_on_a_missing_task_is_not_found_and_on_a_done_task_a_conflict", async () => {
  const { service, taskPort } = await setup();
  await expect(service.start("k-nosuch", "codex", credential)).rejects.toBeInstanceOf(NotFound);
  const done = await new ProjectTasks(taskPort, new CountingIds(2), "work", agent()).create({
    title: "Done",
  });
  await new ProjectTasks(taskPort, new CountingIds(3), "work", agent()).done(done.id);
  await expect(service.start(done.id, "codex", credential)).rejects.toBeInstanceOf(Conflict);
});
test("a_session_reports_steps_status_usage_and_ends", async () => {
  const { plan, runs, service, port } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const own = runs(agent(null, { id: session.id, task: plan.id }));
  await own.steps(session.id, [{ text: "Draw the form", state: "done" }]);
  await own.status(session.id, "stopped");
  await own.usage(session.id, "c-1", {
    "claude-x": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 },
  });
  await own.usage(session.id, "c-1", "unknown");
  const ended = await own.end(session.id);
  expect(ended).toMatchObject({
    steps: [{ text: "Draw the form", state: "done" }],
    status: "stopped",
    usage: [
      {
        claudeSession: "c-1",
        usage: { "claude-x": { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } },
      },
    ],
    ended: { by: "agent" },
  });
  expect(port.revoked).toEqual(["t-aaaaaa"]);
  await expect(own.status(session.id, "again")).rejects.toBeInstanceOf(Conflict);
});
test("a_session_token_reports_on_its_own_session_only", async () => {
  const { plan, runs, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const other = runs(agent(null, { id: "r-bbbbbb", task: plan.id }));
  await expect(other.status(session.id, "stopped")).rejects.toBeInstanceOf(Forbidden);
  expect(await runs(agent()).status(session.id, "running")).toMatchObject({ status: "running" });
});
test("sixty_heartbeats_in_a_minute_leave_one_change", async () => {
  const { plan, runs, service, port, clock } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const own = runs(agent(null, { id: session.id, task: plan.id }));
  clock.stepMs = 999;
  for (let i = 0; i < 60; i++) await own.heartbeat(session.id);
  expect(port.changes.filter((c) => c.change.change === "heartbeat")).toHaveLength(1);
});
test("report_fields_are_refused_when_they_break_the_rules", async () => {
  const { plan, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  for (const attempt of [
    () => service.status(session.id, ""),
    () => service.status(session.id, "two\nlines"),
    () => service.steps(session.id, [{ text: "", state: "done" }]),
    () => service.steps(session.id, [{ text: "x", state: "a\nb" }]),
    () =>
      service.usage(session.id, null, {
        "bad\nmodel": { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
      }),
    () =>
      service.usage(session.id, null, { m: { input: -1, output: 1, cacheRead: 0, cacheWrite: 0 } }),
    () => service.start(plan.id, "", credential),
  ])
    await expect(attempt()).rejects.toBeInstanceOf(LodgeError);
  await expect(service.status("r-nosuch", "x")).rejects.toBeInstanceOf(NotFound);
});
test("a_session_writes_to_its_own_task_and_children_it_creates_there_only", async () => {
  const { taskPort, plan } = await setup();
  const asSession = new ProjectTasks(
    taskPort,
    new CountingIds(5),
    "work",
    agent("planner", { id: "r-aaaaaa", task: plan.id }),
  );
  const child = await asSession.create({ title: "Child", parent: plan.id });
  await asSession.step(child.id, "build");
  await asSession.step(plan.id, "planned");
  const other = await new ProjectTasks(taskPort, new CountingIds(6), "work", agent()).create({
    title: "Other plan",
    kind: "plan",
  });
  await expect(asSession.create({ title: "Elsewhere", parent: other.id })).rejects.toBeInstanceOf(
    Forbidden,
  );
  await expect(asSession.create({ title: "Top" })).rejects.toBeInstanceOf(Forbidden);
  await expect(asSession.step(other.id, "x")).rejects.toBeInstanceOf(Forbidden);
  const theirs = await new ProjectTasks(taskPort, new CountingIds(7), "work", agent()).create({
    title: "Theirs",
    parent: plan.id,
  });
  await expect(asSession.step(theirs.id, "x")).rejects.toBeInstanceOf(Forbidden);
});
test("show_and_list_answer_sessions_of_the_project_or_of_one_task", async () => {
  const { plan, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  expect(await service.show(session.id)).toEqual(session);
  expect(await service.list(plan.id)).toEqual([session]);
  expect(await service.list("k-222222")).toEqual([]);
  expect(await service.list(null)).toEqual([session]);
  await expect(service.show("r-nosuch")).rejects.toBeInstanceOf(NotFound);
});

const COUNTS = (n: number) => ({
  "claude-x": { input: n, output: n, cacheRead: n, cacheWrite: n },
});
test("a_later_report_replaces_usage_in_place_and_unknown_keeps_a_known_figure", async () => {
  const { plan, runs, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const own = runs(agent(null, { id: session.id, task: plan.id }));
  await own.usage(session.id, "c-1", "unknown");
  await own.usage(session.id, "c-1", COUNTS(1));
  await own.usage(session.id, "c-2", COUNTS(2));
  await own.usage(session.id, "c-1", COUNTS(3));
  const run = await own.usage(session.id, "c-1", "unknown");
  expect(run.usage.map((u) => [u.claudeSession, u.usage])).toEqual([
    ["c-1", COUNTS(3)],
    ["c-2", COUNTS(2)],
  ]);
});
test("an_end_from_another_claude_session_than_the_first_to_report_is_refused", async () => {
  const { plan, runs, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const own = runs(agent(null, { id: session.id, task: plan.id }));
  await own.usage(session.id, "c-1", COUNTS(1));
  await own.usage(session.id, "c-nested", COUNTS(2));
  await expect(own.end(session.id, "c-nested")).rejects.toBeInstanceOf(Conflict);
  expect((await own.show(session.id)).ended).toBeNull();
  expect((await own.end(session.id, "c-1")).ended).not.toBeNull();
});
test.each([[null], ["c-1"]] as const)(
  "an_end_is_accepted_before_any_usage_or_without_a_claude_session %p",
  async (claudeSession) => {
    const { plan, runs, service } = await setup();
    const { session } = await service.start(plan.id, "claude-code", credential);
    const own = runs(agent(null, { id: session.id, task: plan.id }));
    expect((await own.end(session.id, claudeSession)).ended).not.toBeNull();
  },
);
test("an_end_without_a_claude_session_is_accepted_after_usage", async () => {
  const { plan, runs, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const own = runs(agent(null, { id: session.id, task: plan.id }));
  await own.usage(session.id, "c-1", COUNTS(1));
  expect((await own.end(session.id)).ended).not.toBeNull();
});
test("a_session_recorded_by_hand_is_stamped_with_where_its_task_stands", async () => {
  const { taskPort, port, clock, plan } = await setup();
  const positions = { of: async () => at(plan.id, "review", 3) };
  const service = new ProjectRuns(
    port,
    taskPort,
    new CountingIds(9),
    clock,
    "work",
    person("ada"),
    positions,
  );
  const { session } = await service.start(plan.id, "claude-code", credential);
  expect([session.place, session.stamp]).toEqual([null, { step: "review", entry: 3 }]);
});
test("a_to_do_names_a_hexadecimal_commit_and_a_branch_or_neither", async () => {
  const { plan, service } = await setup();
  const { session } = await service.start(plan.id, "claude-code", credential);
  const done = { text: "Draw", state: "done", commit: "abc1234", into: "lodge/k-111111" };
  expect((await service.steps(session.id, [done])).steps).toEqual([done]);
  for (const bad of [{ commit: "xyz1234" }, { commit: "abc" }, { into: "a b" }, { into: "" }])
    await expect(service.steps(session.id, [{ ...done, ...bad }])).rejects.toBeInstanceOf(
      LodgeError,
    );
});
