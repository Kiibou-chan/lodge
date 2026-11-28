import { expect, test } from "bun:test";
import {
  agent,
  type LaunchAnswer,
  LodgeError,
  MAX_LIVE_PER_ROOT,
  NotFound,
  type StartWaitReason,
} from "#app";
import type { AgentKind } from "#core";
import {
  ADA,
  AS_SESSION,
  BRIEF,
  CHILD,
  dispatchWorld,
  OTHER,
  ROOT,
  request,
  SESSION,
} from "./dispatch-world.ts";
import { LAPTOP, task } from "./start-world.ts";

const waiting = (reason: StartWaitReason) => ({ kind: "waiting", reason });
const SEED_TOKENS = 1;

test("a_launch_on_a_task_that_does_not_exist_is_not_found", async () => {
  const w = await dispatchWorld();
  await expect(w.dispatch.launch(ADA, request("k-n0ne00", "claude-code"))).rejects.toThrow(
    NotFound,
  );
  expect(w.hub.starts).toEqual([]);
});
test("a_launch_on_an_unassigned_task_is_refused_before_any_item_is_written", async () => {
  const w = await dispatchWorld();
  w.tasks[3] = task(OTHER, null, null);
  w.hub.machines = [];
  w.seen.set(OTHER, 5);
  expect(await w.dispatch.launch(ADA, request(OTHER, "claude-code", 4))).toEqual({
    kind: "refused",
    why: `${OTHER} has no assignee; assign the task first`,
  });
  expect(w.items.items).toEqual([]);
  expect(w.runs.tokens).toHaveLength(SEED_TOKENS);
});
test("a_launch_whose_seen_is_below_the_tasks_last_event_is_refused_before_the_rules", async () => {
  const w = await dispatchWorld();
  w.seen.set(ROOT, 5);
  const token = agent(null, null);
  expect(await w.dispatch.launch(token, request(ROOT, "claude-code", 4))).toEqual({
    kind: "refused",
    why: `${ROOT} changed after you read it; read it again`,
  });
  expect(w.asked).toEqual([]);
  expect(await w.dispatch.launch(token, request(ROOT, "claude-code", 5))).toEqual({
    kind: "refused",
    why: "a project token starts no session",
  });
  expect(await w.dispatch.launch(ADA, request(ROOT, "claude-code", 5))).toMatchObject({
    kind: "started",
  });
});
test("a_launch_by_the_person_names_what_she_read_and_a_known_agent", async () => {
  const w = await dispatchWorld();
  await expect(w.dispatch.launch(ADA, request(ROOT, "claude-code", null))).rejects.toThrow(
    LodgeError,
  );
  await expect(w.dispatch.launch(ADA, request(ROOT, "bash" as AgentKind))).rejects.toThrow(
    "claude-code, codex, or cloud",
  );
  await expect(
    w.dispatch.launch(ADA, { ...request(ROOT, "claude-code"), subject: "k-root00" }),
  ).rejects.toThrow(LodgeError);
  expect(w.hub.starts).toEqual([]);
});
test("no_runner_online_makes_a_start_item_and_holding_one_too", async () => {
  const w = await dispatchWorld();
  w.hub.machines = [];
  expect(await w.dispatch.launch(ADA, request(ROOT, "claude-code"))).toMatchObject(
    waiting("no-runner"),
  );
  w.hub.machines = [LAPTOP];
  expect(await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null))).toMatchObject(
    waiting("held"),
  );
  expect(w.items.items.map((i) => [i.kind, i.reason, i.starter, i.root])).toEqual([
    ["start", "no-runner", "person", ROOT],
    ["start", "held", SESSION, ROOT],
  ]);
});
test("a_held_start_mints_no_token_and_sends_nothing", async () => {
  const w = await dispatchWorld();
  await w.starts.set("work", "held", ADA);
  expect(await w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null))).toMatchObject(
    waiting("held"),
  );
  expect(w.runs.tokens).toHaveLength(SEED_TOKENS);
  expect(w.hub.starts).toEqual([]);
  expect(w.messages).toEqual([]);
});
test("a_codex_start_carries_no_token_and_the_one_its_run_holds_is_revoked_at_once", async () => {
  const w = await dispatchWorld();
  await w.dispatch.launch(ADA, request(ROOT, "codex"));
  expect(w.hub.starts.map((s) => s.start)).toMatchObject([{ agent: "codex", token: null }]);
  expect(w.revoked).toEqual(["t-000001"]);
});
test("a_local_start_carries_a_minted_token_and_a_cloud_start_none", async () => {
  const w = await dispatchWorld();
  const local = await w.dispatch.launch(ADA, request(ROOT, "claude-code"));
  const cloud = await w.dispatch.launch(ADA, request(ROOT, "cloud"));
  expect(local).toMatchObject({ kind: "started", machine: "m-laptop", cloud: null });
  expect(cloud).toMatchObject({ kind: "started", machine: "m-laptop", cloud: "session_abc" });
  const [first, second] = w.hub.starts.map((s) => s.start);
  expect(first).toMatchObject({ token: "lodge_secret1", brief: BRIEF, starter: "person" });
  expect(first).toMatchObject({ mode: "default", root: ROOT, depth: 0, project: "work" });
  expect(second).toMatchObject({ token: null, agent: "cloud", mode: "" });
  expect(w.revoked).toEqual(["t-000002"]);
  const session = (local as Extract<LaunchAnswer, { kind: "started" }>).session;
  expect(await w.placements.ofSession("work", session)).toMatchObject({
    task: ROOT,
    machine: "m-laptop",
    kind: "claude-code",
    mode: "default",
    thread: "q-thrd01",
    starter: "person",
    parent: null,
    depth: 0,
    live: true,
  });
  expect(w.messages[0]).toMatchObject({
    ref: ROOT,
    raises: "question",
    by: session,
    actor: agent(null, { id: session, task: ROOT }),
  });
});
for (const answer of [{ kind: "refused", reason: "busy" } as const, { kind: "lost" } as const])
  test(`a_${answer.kind}_start_ends_the_session_and_revokes_its_token`, async () => {
    const w = await dispatchWorld();
    w.hub.answer = async () => answer;
    const refusal = await w.dispatch.launch(ADA, request(ROOT, "claude-code"));
    expect(refusal).toMatchObject({ kind: "refused" });
    expect((refusal as { why: string }).why).toContain(answer.kind === "lost" ? "answer" : "busy");
    const session = w.hub.starts[0]?.start.session ?? "";
    expect(await w.placements.ofSession("work", session)).toMatchObject({ live: false });
    expect(w.runs.revoked).toEqual(["t-000001"]);
  });
test("a_start_failing_after_its_token_is_minted_revokes_it_in_the_same_call", async () => {
  const w = await dispatchWorld();
  w.failWrites();
  await expect(w.dispatch.launch(ADA, request(ROOT, "claude-code"))).rejects.toThrow(
    "the store is gone",
  );
  expect(w.runs.revoked).toEqual(["t-000001"]);
  expect(w.hub.starts).toEqual([]);
});
test("a_sessions_same_kind_start_is_started_with_an_item_and_the_persons_makes_none", async () => {
  const w = await dispatchWorld();
  const own = await w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null));
  expect(own).toMatchObject({ kind: "started" });
  expect(w.hub.starts[0]?.start).toMatchObject({ starter: SESSION, root: ROOT, depth: 1 });
  await w.dispatch.launch(ADA, request(OTHER, "claude-code"));
  const session = (own as Extract<LaunchAnswer, { kind: "started" }>).session;
  expect(w.items.items.map((i) => [i.kind, i.session, i.starter])).toEqual([
    ["started", session, SESSION],
  ]);
  expect(await w.placements.ofSession("work", session)).toMatchObject({
    parent: SESSION,
    starter: SESSION,
    root: ROOT,
    depth: 1,
  });
});
test("the_fifth_live_start_in_a_chain_is_refused_through_dispatch", async () => {
  const w = await dispatchWorld();
  for (let n = 1; n < MAX_LIVE_PER_ROOT; n += 1)
    await w.placeLive({ session: `r-a1ve0${n}`, parent: SESSION, starter: SESSION, depth: 1 });
  expect(await w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null))).toEqual({
    kind: "refused",
    why: `the chain started by ${SESSION} already has ${MAX_LIVE_PER_ROOT} live sessions; stop one first`,
  });
  expect(w.runs.tokens).toHaveLength(SEED_TOKENS + MAX_LIVE_PER_ROOT - 1);
});
test("open_start_items_count_toward_the_chains_ten_with_its_placements", async () => {
  const w = await dispatchWorld();
  const kid = agent(null, { id: "r-k1d001", task: CHILD });
  await w.placeLive({ session: "r-k1d001", task: CHILD, parent: SESSION, depth: 1 });
  for (let n = 1; n <= 6; n += 1) {
    await w.placeLive({ session: `r-d0ne0${n}`, parent: SESSION, depth: 1 });
    await w.runs.change("work", ADA, { change: "ended", id: `r-d0ne0${n}` });
    w.placements.ended.add(`r-d0ne0${n}`);
  }
  expect(await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null))).toMatchObject(
    waiting("held"),
  );
  expect(await w.dispatch.launch(kid, request(CHILD, "cloud", null))).toMatchObject(
    waiting("held"),
  );
  expect(await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null))).toEqual({
    kind: "refused",
    why: `10 sessions were already started or asked for in the chain started by ${SESSION}`,
  });
  expect(w.items.items).toHaveLength(2);
});
test("no_token_or_brief_reaches_an_answer_an_item_a_placement_or_a_message", async () => {
  const w = await dispatchWorld();
  const answers: unknown[] = [
    await w.dispatch.launch(ADA, request(ROOT, "claude-code")),
    await w.dispatch.launch(AS_SESSION, request(CHILD, "claude-code", null)),
    await w.dispatch.launch(AS_SESSION, request(CHILD, "cloud", null)),
  ];
  w.hub.answer = async () => ({ kind: "refused", reason: "busy" });
  answers.push(await w.dispatch.launch(ADA, request(ROOT, "codex")));
  const placed = await w.placements.liveOn("m-laptop");
  const seen = JSON.stringify([answers, w.items.items, placed, w.messages]);
  expect(seen).not.toContain("lodge_secret");
  expect(seen).not.toContain(BRIEF);
});
