import { expect, test } from "bun:test";
import { agent, Conflict, LodgeError, NotFound, PublishOutcome, person } from "#app";
import { decodeUtf8 } from "#core";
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
    {
      id,
      kind: "start",
      ...WAITING,
      session: null,
      person: "author",
      at: STAMP,
      step: null,
      role: null,
    },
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
      person: "author",
      at: STAMP,
      step: null,
      role: null,
    },
  ]);
});
test("a_step_start_keeps_its_step_and_role_through_a_rebuild", async () => {
  const { starts, database } = await seeded();
  await starts.wait("storage", { ...WAITING, step: "review", role: "reviewer" });
  await starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "r-sess01", {
    step: "build",
    role: "builder",
  });
  const named = (await starts.open("storage")).map((i) => [i.kind, i.step, i.role]);
  expect(named).toEqual([
    ["start", "review", "reviewer"],
    ["started", "build", "builder"],
  ]);
  await rebuild(database);
  expect((await starts.open("storage")).map((i) => [i.kind, i.step, i.role])).toEqual(named);
});
test("a_step_without_a_role_is_refused", async () => {
  const { starts, database } = await seeded();
  const count = (await events(database)).length;
  await expect(starts.wait("storage", { ...WAITING, step: "review" })).rejects.toThrow(
    "a start item names both its step and its role, or neither",
  );
  expect(await events(database)).toHaveLength(count);
});
test("a_start_item_step_or_role_outside_the_name_form_is_refused", async () => {
  const { starts, database } = await seeded();
  const count = (await events(database)).length;
  for (const [step, role] of [
    ["constructor", "reviewer"],
    ["review", "constructor"],
    ["review", "lodge"],
    ["review", "owner"],
  ] as const)
    await expect(starts.wait("storage", { ...WAITING, step, role })).rejects.toThrow(
      "a start item names both its step and its role, or neither",
    );
  expect(await events(database)).toHaveLength(count);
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
  await expect(starts.wait("storage", { ...WAITING, task: "k-zzzzzz" })).rejects.toThrow(
    "no task named k-zzzzzz",
  );
  await expect(
    starts.flag("storage", "k-zzzzzz", "codex", "r-sess00", "k-task00", "r-sess01"),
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
test("wait_and_flag_refuse_a_starter_root_session_agent_or_reason_out_of_bounds", async () => {
  const { starts, database } = await seeded();
  const count = (await events(database)).length;
  for (const given of [
    { ...WAITING, starter: "ada" },
    { ...WAITING, starter: "r-sess00\nx" },
    { ...WAITING, root: "r-sess00" },
    { ...WAITING, task: "task01" },
    { ...WAITING, agent: "claude-code\nx" as "codex" },
    { ...WAITING, agent: "gpt" as "codex" },
    { ...WAITING, reason: null },
    { ...WAITING, reason: "later" as "held" },
  ])
    await expect(starts.wait("storage", given)).rejects.toThrow(LodgeError);
  await expect(
    starts.flag("storage", "k-task01", "codex", "person", "k-task00", "r-sess01"),
  ).rejects.toThrow(LodgeError);
  await expect(
    starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "k-task01"),
  ).rejects.toThrow(LodgeError);
  await expect(
    starts.flag("storage", "k-task01", "codex\n" as "codex", "r-sess00", "k-task00", "r-sess01"),
  ).rejects.toThrow(LodgeError);
  expect((await events(database)).length).toBe(count);
});
test("a_start_item_is_for_the_task's_assignee_when_written_and_stays_theirs", async () => {
  const { starts, tasks } = await seeded();
  const id = await starts.wait("storage", WAITING);
  await tasks.change("storage", agent(), { change: "assigned", id: "k-task01", assignee: null });
  expect((await starts.open("storage")).map((i) => [i.id, i.person])).toEqual([[id, "author"]]);
});
test("wait_and_flag_refuse_a_task_with_no_assignee", async () => {
  const { starts, tasks, database } = await seeded();
  await tasks.change("storage", agent(), { change: "assigned", id: "k-task01", assignee: null });
  const count = (await events(database)).length;
  await expect(starts.wait("storage", WAITING)).rejects.toThrow(Conflict);
  await expect(
    starts.flag("storage", "k-task01", "codex", "r-sess00", "k-task00", "r-sess01"),
  ).rejects.toThrow(Conflict);
  expect((await events(database)).length).toBe(count);
});
test("the_event_body_holds_the_start_item's_fields_only", async () => {
  const { starts, database } = await seeded();
  await starts.wait("storage", { ...WAITING, token: "lodgea_secret" } as typeof WAITING);
  const body = JSON.parse(decodeUtf8((await events(database)).at(-1)?.body ?? new Uint8Array()));
  expect(body).toEqual({ ...WAITING, session: null, person: "author", step: null, role: null });
});
test("the_server_writes_start_items_and_a_person's_answer_is_written_under_her_name", async () => {
  const { starts, database } = await seeded();
  const first = await starts.wait("storage", WAITING);
  const second = await starts.wait("storage", WAITING);
  await starts.close("storage", first, "dismissed", person("author"));
  await starts.close("storage", second, "ended");
  expect((await events(database)).slice(-4).map((e) => e.actor)).toEqual([
    "server",
    "server",
    "author",
    "server",
  ]);
});

test("dismissal_is_scoped_to_project_task_step_and_entry_and_survives_rebuild", async () => {
  const { starts, database } = await seeded();
  const request = { ...WAITING, starter: "lodge", step: "build", role: "builder", entry: 1 };
  const id = await starts.wait("storage", request);
  expect(await starts.dismissed("storage", WAITING.task, "build", 1)).toBe(false);
  await starts.close("storage", id, "dismissed", person("author"));
  expect(await starts.dismissed("storage", WAITING.task, "build", 1)).toBe(true);
  expect(await starts.dismissed("other", WAITING.task, "build", 1)).toBe(false);
  expect(await starts.dismissed("storage", WAITING.root, "build", 1)).toBe(false);
  expect(await starts.dismissed("storage", WAITING.task, "review", 1)).toBe(false);
  expect(await starts.dismissed("storage", WAITING.task, "build", 2)).toBe(false);
  const ended = await starts.wait("storage", { ...request, entry: 2 });
  await starts.close("storage", ended, "ended");
  expect(await starts.dismissed("storage", WAITING.task, "build", 2)).toBe(false);
  const legacy = await starts.wait("storage", {
    ...WAITING,
    starter: "lodge",
    step: "build",
    role: "builder",
  });
  await starts.close("storage", legacy, "dismissed");
  expect(await starts.dismissed("storage", WAITING.task, "build", 2)).toBe(false);
  await rebuild(database);
  expect(await starts.dismissed("storage", WAITING.task, "build", 1)).toBe(true);
  expect(await starts.dismissed("storage", WAITING.task, "build", 2)).toBe(false);
});
