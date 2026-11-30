import { expect, test } from "bun:test";
import {
  type AgentToken,
  agent,
  Conflict,
  Forbidden,
  LodgeError,
  NotFound,
  person,
  type RunStart,
} from "#app";
import { REASON_LIMIT, type RunnerEnd } from "#core";
import { rebuild, SqliteAccounts, SqliteRuns, SqliteStore } from "#store";
import { events, setup, tasksOf } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
function token(id: string, session: string, task = "k-task00"): AgentToken {
  return {
    id,
    project: "storage",
    role: null,
    label: `session ${session}`,
    issued: STAMP,
    revoked: null,
    session: { id: session, task },
    mintedBy: null,
  };
}
function start(id: string, task = "k-task00", tokenId = "t-aaaaaa"): RunStart {
  return { change: "started", id, task, agent: "claude-code", token: tokenId };
}
async function seeded() {
  const context = await setup();
  const tasks = tasksOf(context.database, context.clock);
  await tasks.change("storage", agent(), {
    change: "created",
    id: "k-task00",
    title: "Draw the page",
    text: "",
    kind: "task",
    parent: null,
    assignee: null,
    step: "",
    builtFrom: null,
  });
  const runs = new SqliteRuns(context.database, context.clock);
  const accounts = new SqliteAccounts(context.database, context.clock);
  return { ...context, tasks, runs, accounts };
}

test("a_start_records_the_run_and_issues_its_token_in_one_write", async () => {
  const { runs, accounts, database } = await seeded();
  const before = (await events(database)).length;
  const run = await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  expect(run).toEqual({
    id: "r-run000",
    task: "k-task00",
    agent: "claude-code",
    token: "t-aaaaaa",
    started: STAMP,
    by: "author",
    status: null,
    steps: [],
    heartbeat: null,
    heartbeatMs: null,
    usage: [],
    ended: null,
    endReason: null,
    place: null,
    stamp: null,
  });
  const added = (await events(database)).slice(before);
  expect(added.map((e) => [e.kind, e.project])).toEqual([
    ["token-issued", ""],
    ["run-started", "storage"],
  ]);
  expect(await accounts.tokenFor("hash")).toEqual(token("t-aaaaaa", "r-run000"));
  expect(await runs.runs("storage")).toEqual([run]);
});
test("a_start_on_a_missing_or_done_task_or_a_taken_id_records_nothing", async () => {
  const { runs, tasks, database } = await seeded();
  const credential = { token: token("t-aaaaaa", "r-run000"), hash: "hash" };
  const count = (await events(database)).length;
  await expect(
    runs.start("storage", person("author"), start("r-run000", "k-nosuch"), credential),
  ).rejects.toBeInstanceOf(NotFound);
  await expect(
    runs.start("elsewhere", person("author"), start("r-run000"), credential),
  ).rejects.toBeInstanceOf(NotFound);
  await runs.start("storage", person("author"), start("r-run000"), credential);
  await expect(
    runs.start("storage", person("author"), start("r-run000", "k-task00", "t-bbbbbb"), {
      token: token("t-bbbbbb", "r-run000"),
      hash: "other",
    }),
  ).rejects.toBeInstanceOf(Conflict);
  await tasks.change("storage", agent(), { change: "done", id: "k-task00" });
  await expect(
    runs.start("storage", person("author"), start("r-run001", "k-task00", "t-cccccc"), {
      token: token("t-cccccc", "r-run001"),
      hash: "third",
    }),
  ).rejects.toBeInstanceOf(Conflict);
  expect((await events(database)).length).toBe(count + 3);
});
test("reports_are_run_reported_events_that_leave_the_head_alone", async () => {
  const { runs, database } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  const head = async () =>
    (
      await database.db.selectFrom("heads").selectAll().where("project", "=", "storage").execute()
    )[0]?.rev;
  const rev = await head();
  const session = agent(null, { id: "r-run000", task: "k-task00" });
  await runs.change("storage", session, {
    change: "steps",
    id: "r-run000",
    steps: [{ text: "Draw", state: "done" }],
  });
  await runs.change("storage", session, { change: "status", id: "r-run000", status: "stopped" });
  const run = await runs.change("storage", session, {
    change: "usage",
    id: "r-run000",
    claudeSession: "c-1",
    usage: { m: { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 } },
  });
  expect(run).toMatchObject({
    steps: [{ text: "Draw", state: "done" }],
    status: "stopped",
    usage: [{ claudeSession: "c-1", usage: { m: { input: 1 } } }],
  });
  expect(await head()).toBe(rev);
  const last = (await events(database)).at(-1);
  expect([last?.kind, last?.actor]).toEqual(["run-reported", "agent"]);
  expect(JSON.parse(new TextDecoder().decode(last?.body))).toMatchObject({
    id: "r-run000",
    session: "r-run000",
  });
});
test("one_heartbeat_a_minute_is_recorded_and_the_rest_dropped", async () => {
  const { runs, database, clock } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  const count = (await events(database)).length;
  const beat = (epochMs: number) =>
    runs.change("storage", agent(), { change: "heartbeat", id: "r-run000", epochMs });
  const base = clock.now().epochMs;
  for (let i = 0; i < 60; i++) await beat(base + i * 1000);
  expect((await events(database)).length).toBe(count + 1);
  const next = await beat(base + 60_000);
  expect(next.heartbeatMs).toBe(base + 60_000);
  expect((await events(database)).length).toBe(count + 2);
});
test("an_end_revokes_the_token_and_refuses_later_reports", async () => {
  const { runs, accounts, database } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  const ended = await runs.change("storage", agent(), { change: "ended", id: "r-run000" });
  expect(ended.ended).toEqual({ by: "agent", at: STAMP });
  expect(await accounts.tokenFor("hash")).toBeNull();
  expect((await events(database)).slice(-2).map((e) => e.kind)).toEqual([
    "run-ended",
    "token-revoked",
  ]);
  await expect(
    runs.change("storage", agent(), { change: "status", id: "r-run000", status: "x" }),
  ).rejects.toBeInstanceOf(Conflict);
  await expect(
    runs.change("storage", agent(), { change: "status", id: "r-nosuch", status: "x" }),
  ).rejects.toBeInstanceOf(NotFound);
  await expect(
    runs.change("storage", agent(), { change: "status", id: "r-run000", status: "" }),
  ).rejects.toBeInstanceOf(LodgeError);
});
test("an_end_carries_the_agents_reason_through_a_rebuild_and_an_old_row_reads_none", async () => {
  const { runs, database } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  await expect(
    runs.change("storage", agent(), {
      change: "ended",
      id: "r-run000",
      reason: { by: "agent", text: "two\nlines" },
    }),
  ).rejects.toBeInstanceOf(LodgeError);
  await expect(
    runs.change("storage", agent(), {
      change: "ended",
      id: "r-run000",
      reason: { by: "agent", text: "x".repeat(REASON_LIMIT + 1) },
    }),
  ).rejects.toBeInstanceOf(LodgeError);
  await expect(
    runs.change("storage", agent(), {
      change: "ended",
      id: "r-run000",
      reason: { by: "runner", code: "constructor" as RunnerEnd },
    }),
  ).rejects.toBeInstanceOf(LodgeError);
  const ended = await runs.change("storage", agent(), {
    change: "ended",
    id: "r-run000",
    reason: { by: "agent", text: "the turn failed" },
  });
  expect(ended.endReason).toEqual({ by: "agent", text: "the turn failed" });
  await rebuild(database);
  expect((await runs.runs("storage"))[0]?.endReason).toEqual(ended.endReason);
  const { endReason: _, ...old } = ended;
  await database.db
    .updateTable("runs")
    .set({ body: new TextEncoder().encode(JSON.stringify(old)) })
    .execute();
  expect((await runs.runs("storage"))[0]?.endReason).toBeNull();
});
test("rebuild_replays_runs_and_their_tokens", async () => {
  const { runs, accounts, database } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  await runs.change("storage", agent(), { change: "status", id: "r-run000", status: "running" });
  await runs.change("storage", agent(), { change: "heartbeat", id: "r-run000", epochMs: 5 });
  const before = await runs.runs("storage");
  await database.db
    .insertInto("runs")
    .values({
      project: "storage",
      id: "r-stray0",
      task: "k-task00",
      created: 999,
      body: new Uint8Array(),
    })
    .execute();
  await rebuild(database);
  expect(await runs.runs("storage")).toEqual(before);
  expect((await accounts.tokenFor("hash"))?.session).toEqual({ id: "r-run000", task: "k-task00" });
});
test("a_session_is_a_work_item_of_its_project", async () => {
  const { runs, database, clock } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  const store = new SqliteStore(database, "storage", "author", clock);
  expect(await store.workItem("r-run000")).toEqual({
    id: "r-run000",
    title: "claude-code session on k-task00",
    parent: null,
    creator: null,
    step: null,
  });
  expect(await new SqliteStore(database, "other", "author", clock).workItem("r-run000")).toBeNull();
});
test("an_end_after_the_page_revoked_the_token_keeps_the_first_revocation", async () => {
  const { runs, accounts, database, clock } = await seeded();
  await runs.start("storage", person("author"), start("r-run000"), {
    token: token("t-aaaaaa", "r-run000"),
    hash: "hash",
  });
  await accounts.revokeToken("t-aaaaaa");
  const revoked = (await accounts.tokens())[0]?.revoked;
  await clock.sleep(5);
  await runs.change("storage", agent(), { change: "ended", id: "r-run000" });
  expect((await events(database)).at(-1)?.kind).toBe("run-ended");
  expect((await accounts.tokens())[0]?.revoked).toBe(revoked);
});
test("a_start_minted_by_a_revoked_token_records_nothing", async () => {
  const { runs, accounts, database } = await seeded();
  await accounts.issueToken({ ...token("t-minter", "r-none00"), session: null }, "minter");
  await accounts.revokeToken("t-minter");
  const count = (await events(database)).length;
  await expect(
    runs.start("storage", agent(), start("r-run000"), {
      token: { ...token("t-aaaaaa", "r-run000"), mintedBy: "t-minter" },
      hash: "hash",
    }),
  ).rejects.toThrow(new Forbidden("the token that starts this session was revoked"));
  expect((await events(database)).length).toBe(count);
});
