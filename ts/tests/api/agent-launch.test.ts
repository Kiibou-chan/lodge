import { expect, test } from "bun:test";
import type { Start } from "#core";
import { failure, LAPTOP, result, runnerWorld } from "./runner-world.ts";
import { world } from "./world.ts";

type Started = { kind: "started"; session: string; machine: string; cloud: string | null };

// The person's session on the task, and its session token as the runner received it.
async function launched() {
  const w = await runnerWorld();
  await w.connect();
  const { session } = await result<Started>(w.launch());
  const start = w.received.find((m): m is Start => m.type === "start");
  if (!start?.token) throw new Error("no session token sent");
  const token = start.token;
  const asSession = (body: Record<string, unknown>) =>
    w.fetch(w.request("session-launch", { project: "work", task: w.task, ...body }, token));
  return { w, session, token, asSession };
}

test("a_live_session_launches_its_child_at_once_on_its_own_machine", async () => {
  const { w, session, asSession } = await launched();
  const child = await result<Started>(asSession({ agent: "claude-code" }));
  expect(child).toEqual({
    kind: "started",
    session: expect.stringMatching(/^r-/u),
    machine: LAPTOP,
    cloud: null,
  });
  const placed = await w.runners.placements.ofSession("work", child.session);
  expect(placed).toMatchObject({ starter: session, parent: session, depth: 1, live: true });
  await w.database.close();
});
test("a_session_s_cloud_launch_waits_as_held", async () => {
  const { w, asSession } = await launched();
  expect(await result(asSession({ agent: "cloud" }))).toEqual({
    kind: "waiting",
    item: expect.any(String),
    reason: "held",
  });
  expect(w.received.filter((m) => m.type === "start")).toHaveLength(1);
  await w.database.close();
});
test("a_project_token_starts_no_session", async () => {
  const w = await runnerWorld();
  await w.connect();
  const response = w.fetch(
    w.request("session-launch", { project: "work", task: w.task, agent: "codex" }),
  );
  expect(await failure(response)).toEqual({
    status: 403,
    error: { kind: "forbidden", message: "only a live session or the person starts sessions" },
  });
  expect(w.received.filter((m) => m.type === "start")).toHaveLength(0);
  await w.database.close();
});
test("a_session_lodge_did_not_launch_starts_no_session", async () => {
  const w = await runnerWorld();
  await w.connect();
  const { token } = await result<{ token: string }>(
    w.fetch(w.request("session-start", { project: "work", task: w.task, agent: "codex" })),
  );
  const response = w.fetch(
    w.request("session-launch", { project: "work", task: w.task, agent: "codex" }, token),
  );
  expect(await failure(response)).toEqual({
    status: 403,
    error: { kind: "forbidden", message: "only a live session or the person starts sessions" },
  });
  expect(w.received.filter((m) => m.type === "start")).toHaveLength(0);
  await w.database.close();
});
test("a_session_whose_run_has_ended_starts_no_session", async () => {
  const { w, session, token, asSession } = await launched();
  const ended = await w.fetch(
    w.request("session-end", { project: "work", session, claudeSession: null }, token),
  );
  expect(ended.status).toBe(200);
  const again = await failure(asSession({ agent: "claude-code" }));
  expect(again.status).toBe(401);
  await w.database.close();
});
test.each(["folder", "mode", "sandbox", "executable", "args", "env", "machine", "seen"])(
  "a_session_s_launch_with_%s_is_refused",
  async (field) => {
    const { w, asSession } = await launched();
    expect(await failure(asSession({ agent: "claude-code", [field]: "x" }))).toEqual({
      status: 400,
      error: { kind: "usage", message: `session-launch: unknown field ${field}` },
    });
    expect(w.received.filter((m) => m.type === "start")).toHaveLength(1);
    await w.database.close();
  },
);
test("ending_a_session_by_its_hook_stops_the_sessions_it_launched", async () => {
  const { w, session, token, asSession } = await launched();
  const child = await result<Started>(asSession({ agent: "claude-code" }));
  const ended = await w.fetch(
    w.request("session-end", { project: "work", session, claudeSession: null }, token),
  );
  expect(ended.status).toBe(200);
  expect(w.received).toContainEqual({ type: "stop", session: child.session });
  expect(w.received).toContainEqual({ type: "stop", session });
  expect((await w.runners.placements.ofSession("work", child.session))?.live).toBe(false);
  expect(await result(w.call("session-stop", { project: "work", session }))).toEqual([]);
  await w.database.close();
});
test("a_project_token_ends_no_session_lodge_launched", async () => {
  const { w, session, asSession } = await launched();
  const child = await result<Started>(asSession({ agent: "claude-code" }));
  const before = w.received.length;
  const response = w.fetch(
    w.request("session-end", { project: "work", session, claudeSession: null }),
  );
  expect(await failure(response)).toEqual({
    status: 403,
    error: { kind: "forbidden", message: "a project token stops no session" },
  });
  expect(w.received.slice(before)).toEqual([]);
  expect((await w.runners.placements.ofSession("work", session))?.live).toBe(true);
  expect((await w.runners.placements.ofSession("work", child.session))?.live).toBe(true);
  expect((await w.options.runs.runs("work")).every((run) => run.ended === null)).toBe(true);
  await w.database.close();
});
test("a_project_token_still_ends_a_session_recorded_by_hand", async () => {
  const w = await runnerWorld();
  const { session } = await result<{ session: { id: string } }>(
    w.fetch(w.request("session-start", { project: "work", task: w.task, agent: "codex" })),
  );
  const ended = w.fetch(
    w.request("session-end", { project: "work", session: session.id, claudeSession: null }),
  );
  expect((await ended).status).toBe(200);
  await w.database.close();
});
test("without_runners_a_launch_answers_what_to_do", async () => {
  const w = await world(true, false);
  expect(
    await failure(w.asPerson("session-launch", { project: "work", task: "k-000000", seen: 1 })),
  ).toEqual({
    status: 404,
    error: {
      kind: "not-found",
      message: "this server was started without runners; it launches no sessions",
    },
  });
  expect(await failure(w.asPerson("machines-online"))).toMatchObject({ status: 404 });
  await w.database.close();
});
test("a_launch_names_its_step_and_a_project_without_a_workflow_refuses_it", async () => {
  const { w, asSession } = await launched();
  const refused = { kind: "refused", why: "this project follows no workflow" };
  expect(await result(asSession({ agent: "claude-code", step: "review" }))).toEqual(refused);
  const read = await result<{ seen: number }>(
    w.call("launch-read", { project: "work", task: w.task }),
  );
  const asPerson = { project: "work", task: w.task, agent: "codex", seen: read.seen };
  expect(await result(w.call("session-launch", { ...asPerson, step: "review" }))).toEqual(refused);
  expect(await failure(asSession({ agent: "claude-code", step: 3 }))).toMatchObject({
    status: 400,
  });
  expect(w.received.filter((m) => m.type === "start")).toHaveLength(1);
  await w.database.close();
});
