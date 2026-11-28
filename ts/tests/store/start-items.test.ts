import { expect, test } from "bun:test";
import { agent, LodgeError, NotFound, PublishOutcome } from "#app";
import { rebuild, SqliteStartItems } from "#store";
import { events, setup, tasksOf } from "./support.ts";

const STAMP = "2026-10-29T09:30:00+01:00";
const WAITING = {
  task: "k-task01",
  agent: "claude-code",
  starter: "r-sess00",
  root: "k-task00",
  reason: "held",
} as const;
async function seeded() {
  const context = await setup();
  const tasks = tasksOf(context.database, context.clock);
  for (const id of ["k-task00", "k-task01"])
    await tasks.change("storage", agent(), {
      change: "created",
      id,
      title: "Draw the page",
      text: "",
      kind: "task",
      parent: null,
      assignee: "author",
      step: "",
      builtFrom: null,
    });
  return { ...context, tasks, starts: new SqliteStartItems(context.database, context.clock) };
}
async function head(context: Awaited<ReturnType<typeof seeded>>) {
  return (
    await context.database.db
      .selectFrom("heads")
      .select("rev")
      .where("project", "=", "storage")
      .executeTakeFirstOrThrow()
  ).rev;
}

test("wait_records_an_open_start_item_named_by_the_seq_of_its_event", async () => {
  const { starts, database } = await seeded();
  const id = await starts.wait("storage", WAITING);
  const last = (await events(database)).at(-1);
  expect(last?.kind).toBe("run-start-waiting");
  expect(id).toBe(String(last?.seq));
  expect(await starts.open("storage")).toEqual([
    { id, kind: "start", ...WAITING, session: null, at: STAMP },
  ]);
});
test("flag_records_a_started_item_with_its_session", async () => {
  const { starts, database } = await seeded();
  const id = await starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "r-sess01");
  expect((await events(database)).at(-1)?.kind).toBe("run-start-flagged");
  expect(await starts.open("storage")).toEqual([
    {
      id,
      kind: "started",
      task: "k-task01",
      agent: "codex",
      starter: "r-sess00",
      root: "k-task00",
      session: "r-sess01",
      reason: null,
      at: STAMP,
    },
  ]);
});
test("close_closes_an_open_item_once_and_it_leaves_the_open_list", async () => {
  const { starts, database } = await seeded();
  const first = await starts.wait("storage", WAITING);
  const second = await starts.wait("storage", { ...WAITING, reason: "no-runner" });
  expect(await starts.close("storage", first, "dismissed")).toBe(true);
  const count = (await events(database)).length;
  expect(await starts.close("storage", first, "launched")).toBe(false);
  expect(await starts.close("storage", "999", "dismissed")).toBe(false);
  expect(await starts.close("storage", "not a number", "dismissed")).toBe(false);
  expect((await events(database)).length).toBe(count);
  expect((await events(database)).at(-1)?.kind).toBe("run-start-closed");
  expect((await starts.open("storage")).map((i) => i.id)).toEqual([second]);
});
test("by_starter_answers_the_open_items_one_starter_asked_for", async () => {
  const { starts } = await seeded();
  const mine = await starts.wait("storage", WAITING);
  await starts.wait("storage", { ...WAITING, starter: "person" });
  const flagged = await starts.flag(
    "storage",
    "k-task01",
    "claude-code",
    "r-sess00",
    "k-task00",
    "r-sess02",
  );
  const closed = await starts.wait("storage", WAITING);
  await starts.close("storage", closed, "ended");
  expect((await starts.byStarter("storage", "r-sess00")).map((i) => i.id)).toEqual([mine, flagged]);
});
test("start_items_belong_to_their_project", async () => {
  const { starts, projects } = await seeded();
  await projects.create("other", "author");
  const id = await starts.wait("storage", WAITING);
  expect(await starts.open("other")).toEqual([]);
  expect(await starts.close("other", id, "dismissed")).toBe(false);
  expect(await starts.open("storage")).toHaveLength(1);
});
test("wait_and_flag_refuse_an_unknown_project_or_task", async () => {
  const { starts } = await seeded();
  await expect(starts.wait("nosuch", WAITING)).rejects.toThrow(NotFound);
  await expect(starts.wait("storage", { ...WAITING, task: "k-nosuch" })).rejects.toThrow(
    "no task named k-nosuch",
  );
  await expect(
    starts.flag("storage", "k-nosuch", "codex", "r-sess00", "k-task00", "r-sess01"),
  ).rejects.toThrow(NotFound);
});
test("rebuild_restores_the_start_items", async () => {
  const { starts, database } = await seeded();
  const closed = await starts.wait("storage", WAITING);
  await starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "r-sess01");
  await starts.close("storage", closed, "dismissed");
  const before = await database.db.selectFrom("start_items").selectAll().execute();
  expect(before).toHaveLength(2);
  await rebuild(database);
  expect(await database.db.selectFrom("start_items").selectAll().execute()).toEqual(before);
  expect(await starts.open("storage")).toHaveLength(1);
});
test("start_item_events_move_no_head_and_reject_no_publish_between_a_read_and_it", async () => {
  const context = await seeded();
  const { starts, store } = context;
  const rev = await head(context);
  const [base] = await store.trees();
  const id = await starts.wait("storage", WAITING);
  await starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "r-sess01");
  await starts.close("storage", id, "dismissed");
  expect(await head(context)).toBe(rev);
  expect(
    await store.publish(base, new Map([["lodge/attachments/d-aaaaaa/a.txt", "a\n"]]), "a"),
  ).toBe(PublishOutcome.PUBLISHED);
});
test("wait_and_flag_refuse_a_starter_root_or_session_that_is_not_an_id", async () => {
  const { starts, database } = await seeded();
  const count = (await events(database)).length;
  for (const given of [
    { ...WAITING, starter: "ada" },
    { ...WAITING, starter: "r-sess00\nx" },
    { ...WAITING, root: "r-sess00" },
  ])
    await expect(starts.wait("storage", given)).rejects.toThrow(LodgeError);
  await expect(
    starts.flag("storage", "k-task01", "codex", "person", "k-task00", "r-sess01"),
  ).rejects.toThrow(LodgeError);
  await expect(
    starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "k-task01"),
  ).rejects.toThrow(LodgeError);
  expect((await events(database)).length).toBe(count);
});
