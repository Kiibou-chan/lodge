import type { ActStamp } from "#app";
import { person } from "#app";
import type { Step, StepMove, TaskChange, TaskKind, Workflow } from "#core";
import {
  placeOnCreate,
  rebuild,
  SqliteClaims,
  SqlitePositions,
  SqliteSettings,
  SqliteWorkflows,
} from "#store";
import { setup, tasksOf } from "./support.ts";

const AT = "2026-11-28T09:30:00+01:00";
function step(name: string, next: string): Step {
  return {
    name,
    acts: { kind: "lodge" },
    movesOn: { kind: "next" },
    reviews: 1,
    starts: "hand",
    runsOn: "any-runner",
    takes: [],
    gives: [],
    onFail: null,
    // biome-ignore lint/suspicious/noThenProperty: then is the workflow document's own key.
    then: next,
    checklist: [],
    requires: "reported",
  };
}
const START = { mayStartRoles: {}, maxDepth: 2, maxLive: 4 };
export function workflowOf(kind: TaskKind, names: readonly string[]): Workflow {
  return {
    kind,
    steps: names.map((name, i) => step(name, names[i + 1] ?? "done")),
    start: START,
  };
}
export function created(id: string, kind: TaskKind = "task", parent: string | null = null) {
  return {
    change: "created",
    id,
    title: "Draw the page",
    text: "",
    kind,
    parent,
    assignee: null,
    step: "",
    builtFrom: null,
  } as const satisfies TaskChange;
}
export function moveOf(task: string, from: string | null, to: string): StepMove {
  return {
    task,
    from,
    to,
    entry: 0,
    basis: "reported",
    by: "",
    reason: null,
    skipped: [],
    relayed: null,
    claims: [],
    rests: [],
    reverses: null,
    at: "",
  };
}
// A project whose task workflow is build, review, fix, with tasks placed on creation.
export async function adopted(names: readonly string[] = ["build", "review", "fix"]) {
  const context = await setup();
  const { database, clock } = context;
  const workflows = new SqliteWorkflows(database, clock);
  const positions = new SqlitePositions(database, clock);
  const claims = new SqliteClaims(database, clock);
  const settings = new SqliteSettings(database, clock);
  const tasks = tasksOf(database, clock);
  const place = placeOnCreate(clock);
  const create = async (change: ReturnType<typeof created>) => {
    const task = await tasks.change("storage", person("author"), change);
    await database.db
      .transaction()
      .execute((tx) => place(tx, "storage", person("author"), change, task));
    return task;
  };
  await workflows.set("storage", person("author"), "text", workflowOf("task", names), {}, null);
  return { ...context, workflows, positions, claims, settings, tasks, create };
}
// An act held in the author's name, its row open.
export async function heldAct(context: Awaited<ReturnType<typeof adopted>>): Promise<number> {
  const row = await context.database.db
    .insertInto("events")
    .values({
      project: "storage",
      kind: "act-held",
      path: null,
      body: new TextEncoder().encode(
        JSON.stringify({ kind: "act", project: "storage", act: "go", person: "author" }),
      ),
      message: null,
      actor: "agent builder",
      at: AT,
    })
    .returning("seq")
    .executeTakeFirstOrThrow();
  await rebuild(context.database);
  return row.seq;
}
export function stamp(
  seq: number,
  event: ActStamp["event"],
  from: ActStamp["from"],
  by: ActStamp["by"] = event === "act-applied" ? "agent" : "person",
): ActStamp {
  return { seq, event, from, by };
}
export async function heldState(context: Awaited<ReturnType<typeof adopted>>, seq: number) {
  const row = await context.database.db
    .selectFrom("held")
    .select("state")
    .where("seq", "=", seq)
    .executeTakeFirst();
  return row?.state;
}
