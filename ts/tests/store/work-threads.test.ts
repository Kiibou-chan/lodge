import { expect, test } from "bun:test";
import { PublishOutcome, person, Role } from "#app";
import { writeThread } from "#core";
import { rebuild, SqliteStore } from "#store";
import { message, thread } from "../core/builders.ts";
import { events, setup } from "./support.ts";

const ID = "q-111111",
  FIRST = "first text",
  SECOND = "second text";

test("a_work_thread_is_stored_apart_from_the_tree_and_survives_a_rebuild", async () => {
  const { store, database } = await setup();
  const [before] = await store.trees();
  expect(await store.publishWorkThread(ID, "k-aaaaaa", null, FIRST, "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
  expect(await store.workThreads()).toEqual(new Map([[ID, FIRST]]));
  const [after] = await store.trees();
  expect(after).toEqual(before);
  expect((await events(database)).at(-1)).toMatchObject({ kind: "work-thread", path: null });
  await rebuild(database);
  expect(await store.workThreads()).toEqual(new Map([[ID, FIRST]]));
  expect((await store.trees())[0]).toEqual(before);
});

test("a_work_thread_write_is_rejected_when_its_stored_text_moved", async () => {
  const { store, database } = await setup();
  await store.publishWorkThread(ID, "k-aaaaaa", null, FIRST, "ask");
  const before = await events(database);
  expect(await store.publishWorkThread(ID, "k-aaaaaa", null, SECOND, "ask")).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await store.publishWorkThread(ID, "k-aaaaaa", "stale", SECOND, "reply")).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await events(database)).toEqual(before);
  expect(await store.publishWorkThread(ID, "k-aaaaaa", FIRST, SECOND, "reply")).toBe(
    PublishOutcome.PUBLISHED,
  );
  expect(await store.workThreads()).toEqual(new Map([[ID, SECOND]]));
});

test("a_work_thread_write_between_a_record_read_and_its_publish_rejects_nothing", async () => {
  const { store } = await setup();
  const [read] = await store.trees();
  await store.publishWorkThread(ID, "a-bbbbbb", null, FIRST, "ask");
  expect(await store.publish(read, new Map([["lodge/threads/q-222222.md", "x"]]), "ask")).toBe(
    PublishOutcome.PUBLISHED,
  );
});

test("an_approved_work_thread_message_closes_its_hold_in_the_same_write", async () => {
  const { store } = await setup();
  const held = await store.hold({
    kind: "message",
    person: "author",
    by: "agent",
    operation: "ask",
    ref: "k-aaaaaa",
    raises: "question",
    text: "Ready?",
    where: "chat",
    when: "2026-10-29T09:30",
  });
  expect(await store.publishWorkThread(ID, "k-aaaaaa", null, FIRST, "ask", held + 1)).toBe(
    PublishOutcome.REJECTED,
  );
  expect(await store.workThreads()).toEqual(new Map());
  expect(await store.publishWorkThread(ID, "k-aaaaaa", null, FIRST, "ask", held)).toBe(
    PublishOutcome.PUBLISHED,
  );
  expect(await store.held()).toEqual([]);
});

test("a_work_thread_needs_its_project", async () => {
  const { database, clock } = await setup();
  const missing = new SqliteStore(database, "missing", "author", clock);
  await expect(missing.publishWorkThread(ID, "k-aaaaaa", null, FIRST, "ask")).rejects.toThrow(
    "no project named missing",
  );
});

test("the_server_knows_no_work_items_yet", async () => {
  const { store } = await setup();
  expect(await store.workItem("k-aaaaaa")).toBeNull();
});

test("a_name_used_as_a_role_on_a_work_thread_cannot_join", async () => {
  const { store, projects, database } = await setup();
  const t = thread({ id: "q-bbbbbb", about: "k-aaaaaa", messages: [message({ by: "builder" })] });
  await store.publishWorkThread(t.id, t.about, null, writeThread(t, undefined, "work items"), "");
  const before = await events(database);
  await expect(
    projects.addMember("storage", "builder", Role.MEMBER, person("author")),
  ).rejects.toThrow("builder is a role in q-bbbbbb, so it cannot name a person");
  expect(await events(database)).toEqual(before);
});
