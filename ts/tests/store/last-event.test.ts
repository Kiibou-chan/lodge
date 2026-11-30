import { expect, test } from "bun:test";
import { agent, BRIEF_PARTS, type BriefPart, person } from "#app";
import type { TaskChange } from "#core";
import { lastEventOf, SqliteArtefacts, SqliteClaims, SqliteRuns } from "#store";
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
const TASK = "k-child0";
async function seeded() {
  const context = await setup();
  const tasks = tasksOf(context.database, context.clock);
  const planner = agent("planner");
  await tasks.change("storage", planner, created("k-plan00", null, "plan"));
  await tasks.change("storage", planner, created(TASK, "k-plan00"));
  await tasks.change("storage", planner, created("k-other0", null));
  const artefacts = new SqliteArtefacts(context.database, context.clock);
  await artefacts.upload("storage", planner, {
    id: "a-art000",
    task: TASK,
    name: "page.html",
    kind: "mock",
    mediaType: "text/html",
    bytes: new Uint8Array([0, 255, 1]),
    review: null,
  });
  const runs = new SqliteRuns(context.database, context.clock);
  await runs.start(
    "storage",
    person("author"),
    { change: "started", id: "r-run000", task: TASK, agent: "claude-code", token: "t-aaaaaa" },
    {
      token: {
        id: "t-aaaaaa",
        project: "storage",
        role: null,
        label: "session r-run000",
        issued: "2026-10-29T09:30:00+01:00",
        revoked: null,
        session: { id: "r-run000", task: TASK },
        mintedBy: null,
      },
      hash: "hash",
    },
  );
  return { ...context, tasks, planner, artefacts, runs, lastEvent: lastEventOf(context.database) };
}
type Seeded = Awaited<ReturnType<typeof seeded>>;
const lastSeq = async (c: Seeded) => (await events(c.database)).at(-1)?.seq ?? -1;
let threads = 0;
const threadAbout = (c: Seeded, about: string) => {
  threads += 1;
  const id = `q-${String(threads).padStart(6, "0")}`;
  return c.store.publishWorkThread({ id, about, base: null, text: "a", messages: 1 }, "ask");
};
const step = (c: Seeded, id: string) =>
  c.tasks.change("storage", c.planner, { change: "step", id, step: "drawn" });
// For each part the brief shows, a task and a change to that part of its brief.
const MOVERS: Record<BriefPart, readonly [string, (c: Seeded) => Promise<unknown>]> = {
  workflow: [
    TASK,
    (c) =>
      new SqliteClaims(c.database, c.clock).record("storage", person("author"), {
        task: TASK,
        step: "build",
        entry: 1,
        item: "committed",
        kind: "commit",
        outcome: "unknown",
        reason: "no repository set",
        settings: 0,
        withdrawn: false,
        at: "",
      }),
  ],
  flags: [
    TASK,
    (c) =>
      c.runs.change("storage", person("author"), {
        change: "status",
        id: "r-run000",
        status: "working",
      }),
  ],
  task: [TASK, (c) => step(c, TASK)],
  parent: [TASK, (c) => step(c, "k-plan00")],
  children: ["k-plan00", (c) => step(c, TASK)],
  artefacts: [
    TASK,
    (c) =>
      c.artefacts.upload("storage", c.planner, {
        id: "a-art000",
        task: TASK,
        name: "page.html",
        kind: "mock",
        mediaType: "text/html",
        bytes: new Uint8Array([2]),
        review: null,
      }),
  ],
  decisions: [
    TASK,
    async (c) => {
      const [base] = await c.store.trees();
      if (!base) throw new Error("no tree");
      const file = new Map([["lodge/decisions/d-dec000.md", `work_item: ${TASK}\n`]]);
      return c.store.publish(base, file, "decide");
    },
  ],
  threads: [TASK, (c) => threadAbout(c, "a-art000")],
  sessions: [
    TASK,
    (c) =>
      c.runs.change("storage", person("author"), { change: "status", id: "r-run000", status: "x" }),
  ],
};
for (const part of BRIEF_PARTS)
  test(`a_change_to_the_briefs_${part}_moves_the_tasks_last_event_and_no_other_tasks`, async () => {
    const c = await seeded();
    const other = await c.lastEvent("storage", "k-other0");
    const [of, move] = MOVERS[part];
    await move(c);
    expect(await c.lastEvent("storage", of)).toBe(await lastSeq(c));
    expect(await c.lastEvent("storage", "k-other0")).toBe(other);
  });
test("threads_about_the_tasks_session_and_itself_move_its_last_event_and_a_childs_do_not_move_its_plans", async () => {
  const c = await seeded();
  for (const about of ["r-run000", TASK]) {
    await threadAbout(c, about);
    expect(await c.lastEvent("storage", TASK)).toBe(await lastSeq(c));
  }
  const before = await c.lastEvent("storage", "k-plan00");
  await threadAbout(c, TASK);
  expect(await c.lastEvent("storage", "k-plan00")).toBe(before);
});
test("the_last_event_of_an_unknown_task_or_another_projects_is_zero", async () => {
  const c = await seeded();
  await c.projects.create("elsewhere", "author");
  expect(await c.lastEvent("storage", "k-none00")).toBe(0);
  expect(await c.lastEvent("elsewhere", "k-plan00")).toBe(0);
});
