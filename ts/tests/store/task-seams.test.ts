import { expect, test } from "bun:test";
import { agent, PublishOutcome } from "#app";
import { setup, tasksOf } from "./support.ts";

const CREATED = {
  change: "created",
  id: "k-000001",
  title: "Draw the page",
  text: "",
  kind: "task",
  parent: null,
  assignee: null,
  step: "sketch",
  builtFrom: null,
} as const;

test("a_task_event_between_a_read_and_its_publish_does_not_reject_the_publish", async () => {
  const { database, clock, store } = await setup();
  const [base] = await store.trees();
  await tasksOf(database, clock).change("storage", agent(), CREATED);
  expect(
    await store.publish(base, new Map([["lodge/attachments/d-aaaaaa/a.txt", "a\n"]]), "a"),
  ).toBe(PublishOutcome.PUBLISHED);
});
test("work_item_answers_a_task_of_this_project_and_null_otherwise", async () => {
  const { database, clock, projects, store } = await setup();
  const tasks = tasksOf(database, clock);
  await tasks.change("storage", agent(), CREATED);
  await projects.create("other", "author");
  await tasks.change("other", agent(), { ...CREATED, id: "k-000002" });
  expect(await store.workItem("k-000001")).toEqual({
    id: "k-000001",
    title: "Draw the page",
    parent: null,
    creator: null,
    step: "sketch",
  });
  expect(await store.workItem("k-000002")).toBeNull();
  expect(await store.workItem("k-nosuch")).toBeNull();
  expect(await store.workItem("a-000001")).toBeNull();
});
