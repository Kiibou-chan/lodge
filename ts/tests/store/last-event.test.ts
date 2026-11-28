import { expect, test } from "bun:test";
import { agent } from "#app";
import type { TaskChange } from "#core";
import { lastEventOf } from "#store";
import { events, setup, tasksOf } from "./support.ts";

function created(id: string, parent: string | null, kind: "task" | "plan" = "task") {
  return {
    change: "created",
    id,
    title: "Draw the page",
    text: "A page with one form.",
    kind,
    parent,
    assignee: null,
    step: "",
    builtFrom: null,
  } as const satisfies TaskChange;
}
async function seeded() {
  const context = await setup();
  const tasks = tasksOf(context.database, context.clock);
  const planner = agent("planner");
  await tasks.change("storage", planner, created("k-plan00", null, "plan"));
  await tasks.change("storage", planner, created("k-child0", "k-plan00"));
  await tasks.change("storage", planner, created("k-other0", null));
  return { ...context, tasks, planner, lastEvent: lastEventOf(context.database) };
}
const lastSeq = async (c: Awaited<ReturnType<typeof seeded>>) =>
  (await events(c.database)).at(-1)?.seq ?? -1;

test("the_last_event_of_a_task_counts_its_own_changes_its_childrens_and_their_threads", async () => {
  const c = await seeded();
  const other = await lastSeq(c);
  expect(await c.lastEvent("storage", "k-other0")).toBe(other);
  expect(await c.lastEvent("storage", "k-plan00")).toBe(other - 1);
  await c.tasks.change("storage", c.planner, { change: "step", id: "k-child0", step: "drawn" });
  expect(await c.lastEvent("storage", "k-plan00")).toBe(await lastSeq(c));
  expect(await c.lastEvent("storage", "k-child0")).toBe(await lastSeq(c));
  const write = { id: "q-111111", about: "k-child0", base: null, text: "a", messages: 1 };
  await c.store.publishWorkThread(write, "ask");
  expect(await c.lastEvent("storage", "k-plan00")).toBe(await lastSeq(c));
  expect(await c.lastEvent("storage", "k-other0")).toBe(other);
});
test("the_last_event_of_an_unknown_task_or_another_projects_is_zero", async () => {
  const c = await seeded();
  await c.projects.create("elsewhere", "author");
  expect(await c.lastEvent("storage", "k-none00")).toBe(0);
  expect(await c.lastEvent("elsewhere", "k-plan00")).toBe(0);
});
