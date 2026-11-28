import { expect, test } from "bun:test";
import { PublishOutcome, person, Role, type WorkThreadWrite } from "#app";
import { encodeUtf8, writeThread } from "#core";
import { rebuild, SqliteStore } from "#store";
import { message, thread } from "../core/builders.ts";
import { events, setup } from "./support.ts";

const ID = "q-111111",
  FIRST = "first text",
  SECOND = "second text";
function write(
  about: string,
  base: string | null,
  text: string,
  extra: Partial<WorkThreadWrite> = {},
): WorkThreadWrite {
  return { id: ID, about, base, text, messages: 1, ...extra };
}
async function texts(store: SqliteStore, about?: string) {
  return (await store.workThreads(about)).map((row) => [row.id, row.text]);
}

test("a_work_thread_is_stored_apart_from_the_tree_and_survives_a_rebuild", async () => {
  const { store, database } = await setup();
  const [before] = await store.trees();
  expect(await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
  expect(await texts(store)).toEqual([[ID, FIRST]]);
  const [after] = await store.trees();
  expect(after).toEqual(before);
  expect((await events(database)).at(-1)).toMatchObject({ kind: "work-thread", path: null });
  const rows = await store.workThreads();
  await rebuild(database);
  expect(await store.workThreads()).toEqual(rows);
  expect((await store.trees())[0]).toEqual(before);
});

test("a_work_thread_write_is_rejected_when_its_stored_text_moved", async () => {
  const { store, database } = await setup();
  await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask");
  const before = await events(database);
  expect(await store.publishWorkThread(write("k-aaaaaa", null, SECOND), "ask")).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await store.publishWorkThread(write("k-aaaaaa", "stale", SECOND), "reply")).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await events(database)).toEqual(before);
  expect(
    await store.publishWorkThread(write("k-aaaaaa", FIRST, SECOND, { messages: 2 }), "reply"),
  ).toBe(PublishOutcome.PUBLISHED);
  expect(await texts(store)).toEqual([[ID, SECOND]]);
});

test("a_work_thread_write_between_a_record_read_and_its_publish_rejects_nothing", async () => {
  const { store } = await setup();
  const [read] = await store.trees();
  await store.publishWorkThread(write("a-bbbbbb", null, FIRST), "ask");
  expect(await store.publish(read, new Map([["lodge/threads/q-222222.md", "x"]]), "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
});

const HELD = {
  kind: "message",
  person: "author",
  by: "agent",
  operation: "ask",
  ref: "k-aaaaaa",
  raises: "question",
  text: "Ready?",
  where: "chat",
  when: "2026-10-29T09:30",
} as const;
test("an_approved_work_thread_message_closes_its_hold_in_the_same_write", async () => {
  const { store } = await setup();
  const held = await store.hold(HELD);
  expect(await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask", held + 1)).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await store.workThreads()).toEqual([]);
  expect(await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask", held)).toBe(
    PublishOutcome.PUBLISHED,
  );
  expect(await store.held()).toEqual([]);
});

test("approving_a_work_thread_message_leaves_the_tree_revision_alone", async () => {
  const { store, database } = await setup();
  const held = await store.hold(HELD);
  const [read] = await store.trees();
  await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask", held);
  expect((await events(database)).at(-1)?.kind).toBe("work-approved");
  expect((await store.trees())[0].rev).toBe(read.rev);
  expect(await store.publish(read, new Map([["lodge/threads/q-222222.md", "x"]]), "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
  const settled = await database.db.selectFrom("held").select("state").execute();
  await rebuild(database);
  expect(await database.db.selectFrom("held").select("state").execute()).toEqual(settled);
  expect(settled).toEqual([{ state: "approved" }]);
});

test("holding_and_declining_a_work_thread_message_leave_the_tree_revision_alone", async () => {
  const { store, database } = await setup();
  await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask");
  const [read] = await store.trees();
  const opening = await store.hold(HELD);
  const reply = await store.hold({ ...HELD, operation: "reply", ref: ID });
  await store.decline(opening, "Not now.");
  await store.decline(reply, "Not now.");
  expect((await events(database)).slice(-4).map((e) => e.kind)).toEqual([
    "work-held",
    "work-held",
    "work-declined",
    "work-declined",
  ]);
  expect((await store.trees())[0].rev).toBe(read.rev);
  expect(await store.publish(read, new Map([["lodge/threads/q-222222.md", "x"]]), "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
  const settled = await database.db.selectFrom("held").selectAll().orderBy("seq").execute();
  await rebuild(database);
  expect(await database.db.selectFrom("held").selectAll().orderBy("seq").execute()).toEqual(
    settled,
  );
  expect(settled.map((row) => row.state)).toEqual(["declined", "declined"]);
});

test("a_held_message_on_a_record_thread_keeps_the_record_kinds", async () => {
  const { store, database } = await setup();
  const held = await store.hold({ ...HELD, operation: "reply", ref: "q-999999" });
  await store.decline(held, "No.");
  expect((await events(database)).slice(-2).map((e) => e.kind)).toEqual(["held", "declined"]);
});

test("a_work_thread_is_refused_under_the_id_of_a_record_thread", async () => {
  const { store } = await setup();
  const [read] = await store.trees();
  await store.publish(read, new Map([[`lodge/threads/${ID}.md`, "x"]]), "ask");
  expect(await store.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask")).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await store.workThreads()).toEqual([]);
});

test("work_threads_answer_about_seq_cursors_and_the_opening_slots", async () => {
  const { store } = await setup();
  await store.publishWorkThread(
    write("k-aaaaaa", null, FIRST, { session: "r-cccccc", options: ["Yes", "No"] }),
    "ask",
  );
  await store.publishWorkThread(
    { id: "q-222222", about: "a-bbbbbb", base: null, text: "other", messages: 1 },
    "ask",
  );
  await store.publishWorkThread(write("k-aaaaaa", FIRST, SECOND, { messages: 3 }), "reply");
  const [row] = await store.workThreads("k-aaaaaa");
  const all = await store.workThreads();
  const asked = all.find((r) => r.id === "q-222222")?.seq ?? 0;
  expect(row).toEqual({
    id: ID,
    about: "k-aaaaaa",
    text: SECOND,
    seq: asked + 1,
    cursors: [asked - 1, asked + 1, asked + 1],
    writers: ["r-cccccc", null, null],
    session: "r-cccccc",
    options: ["Yes", "No"],
  });
  expect(all.map((r) => [r.id, r.about, r.session, r.options])).toEqual([
    [ID, "k-aaaaaa", "r-cccccc", ["Yes", "No"]],
    ["q-222222", "a-bbbbbb", null, null],
  ]);
  expect(await store.workThreads("k-nosuch")).toEqual([]);
});

test("a_work_thread_needs_its_project", async () => {
  const { database, clock } = await setup();
  const missing = new SqliteStore(database, "missing", "author", clock);
  await expect(missing.publishWorkThread(write("k-aaaaaa", null, FIRST), "ask")).rejects.toThrow(
    "no project named missing",
  );
});

test("work_item_is_null_without_a_task", async () => {
  const { store } = await setup();
  expect(await store.workItem("k-aaaaaa")).toBeNull();
});

test("a_name_used_as_a_role_on_a_work_thread_cannot_join", async () => {
  const { store, projects, database } = await setup();
  const t = thread({ id: "q-bbbbbb", about: "k-aaaaaa", messages: [message({ by: "builder" })] });
  const text = writeThread(t, undefined, "work items");
  await store.publishWorkThread({ id: t.id, about: t.about, base: null, text, messages: 1 }, "");
  const before = await events(database);
  await expect(
    projects.addMember("storage", "builder", Role.MEMBER, person("author")),
  ).rejects.toThrow("builder is a role in q-bbbbbb, so it cannot name a person");
  expect(await events(database)).toEqual(before);
});

test("a_kind_that_only_starts_like_a_task_kind_fails_replay", async () => {
  const { database } = await setup();
  await database.db
    .insertInto("events")
    .values({
      project: "storage",
      at: "2026-10-29T09:30:00+01:00",
      actor: "agent",
      kind: "task-unknown",
      path: null,
      body: encodeUtf8("{}"),
      message: null,
    })
    .execute();
  await expect(rebuild(database)).rejects.toThrow("unknown event kind: task-unknown");
});

test("each_message_of_a_work_thread_names_the_session_that_wrote_it", async () => {
  const { store, database } = await setup();
  const opened = { session: "r-aaaaaa", options: ["Yes", "No"] };
  await store.publishWorkThread(write("k-aaaaaa", null, FIRST, opened), "ask");
  await store.publishWorkThread(write("k-aaaaaa", FIRST, SECOND, { messages: 2 }), "reply");
  await store.publishWorkThread(
    write("k-aaaaaa", SECOND, "third", { messages: 3, session: "r-bbbbbb", options: ["Maybe"] }),
    "reply",
  );
  const [row] = await store.workThreads();
  expect(row).toMatchObject({ ...opened, writers: ["r-aaaaaa", null, "r-bbbbbb"] });
  await rebuild(database);
  expect(await store.workThreads()).toEqual([row as NonNullable<typeof row>]);
});
