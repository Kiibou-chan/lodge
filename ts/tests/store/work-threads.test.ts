import { expect, test } from "bun:test";
import { PublishOutcome } from "#app";
import { load } from "#core";
import { rebuild } from "#store";
import { events, setup } from "./support.ts";

const PATH = "work/threads/q-111111.md";
const TEXT = `---
id: q-111111
kind: thread
about: k-aaaaaa
raises: question
state: open
opened: 2026-10-29T09:30:00+01:00
---

## Message 1

by: coordinator
when: 2026-10-29T09:30:00+01:00

Which?
`;

test("a_work_thread_is_stored_and_survives_a_rebuild", async () => {
  const { store, database } = await setup();
  const outcome = await store.publish((await store.trees())[0], new Map([[PATH, TEXT]]), "ask");
  expect(outcome).toBe(PublishOutcome.PUBLISHED);
  const [current] = await store.trees();
  expect(current.files.get(PATH)).toBe(TEXT);
  expect(load(current).threads.get("q-111111")?.about).toBe("k-aaaaaa");
  await rebuild(database);
  expect((await store.trees())[0].files.get(PATH)).toBe(TEXT);
});

test.each([
  "work/x",
  "work/threads/x.md",
  "work/threads/q-111111.txt",
  "work/threads/sub/q-111111.md",
  "work/threads/../q-111111.md",
  "work/tasks/q-111111.md",
])("only_work_thread_files_are_stored_outside_lodge %s", async (path) => {
  const { store, database } = await setup();
  const before = await events(database);
  await expect(store.publish((await store.trees())[0], new Map([[path, "x"]]), "")).rejects.toThrow(
    `${path} is outside lodge/, which is all the store writes`,
  );
  expect(await events(database)).toEqual(before);
});
