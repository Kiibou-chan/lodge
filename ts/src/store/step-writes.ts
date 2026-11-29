import type { Transaction } from "kysely";
import { type ActStamp, actorText, type Clock, LODGE, stampOf, type Writer } from "#app";
import {
  decodeUtf8,
  END_STEP,
  TaskKind as Kinds,
  type StepMove,
  type StepPosition,
  type Task,
  type TaskKind,
  type Workflow,
} from "#core";
import { stampAct } from "./act-stamps.ts";
import { appendEvents, json } from "./events.ts";
import type { Tables } from "./schema.ts";
import { writeTaskChange } from "./tasks.ts";
import {
  STEP_MOVED,
  STEP_PLACED,
  type StepBody,
  storedWorkflow,
  WORKFLOW_SET,
} from "./workflow-events.ts";

type Tx = Transaction<Tables>;
export async function positionRow(
  tx: Tx,
  project: string,
  task: string,
): Promise<StepPosition | null> {
  const row = await tx
    .selectFrom("step_positions")
    .select("body")
    .where("project", "=", project)
    .where("task", "=", task)
    .executeTakeFirst();
  return row ? (JSON.parse(decodeUtf8(row.body)) as StepPosition) : null;
}
export async function workflowRow(tx: Tx, project: string, kind: TaskKind) {
  const row = await tx
    .selectFrom("workflows")
    .select(["seq", "body"])
    .where("project", "=", project)
    .where("kind", "=", kind)
    .orderBy("seq", "desc")
    .executeTakeFirst();
  return row ? storedWorkflow(project, row) : null;
}
// The stamp's event when the act is at its from state; null when there is no stamp.
export async function stamped(
  tx: Tx,
  project: string,
  writer: Writer,
  at: string,
  stamp: ActStamp | null,
  reason: string | null,
): Promise<"done" | "already"> {
  if (stamp === null) return "done";
  return stampAct(tx, project, actorText(writer), at, stamp, reason);
}
// A record's own value under key; a step named like an Object member reads as absent.
export function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}
export function hasStep(workflow: Workflow, step: string): boolean {
  return step === END_STEP || workflow.steps.some((s) => s.name === step);
}
// The steps before step in the workflow that the task never entered.
export function skippedBefore(
  workflow: Workflow,
  step: string,
  entries: Readonly<Record<string, number>>,
): string[] {
  const names = workflow.steps.map((s) => s.name);
  const end = step === END_STEP ? names.length : names.indexOf(step);
  return names.slice(0, Math.max(end, 0)).filter((name) => !own(entries, name));
}
export function afterMove(before: StepPosition, to: string, at: string): StepPosition {
  const entry = (own(before.entries, to) ?? 0) + 1;
  return { ...before, step: to, entry, entries: { ...before.entries, [to]: entry }, since: at };
}
export async function appendStep(
  tx: Tx,
  project: string,
  writer: Writer,
  at: string,
  body: StepBody,
): Promise<void> {
  const kind = body.before === null ? STEP_PLACED : STEP_MOVED;
  await appendEvents(tx, project, actorText(writer), at, [
    { kind, path: null, body: json(body), message: null },
  ]);
}
// A plan placed with no branch takes lodge/<plan id>, named by lodge.
export async function branchPlan(tx: Tx, project: string, task: Task, clock: Clock): Promise<void> {
  if (task.kind !== Kinds.PLAN || task.branch !== null) return;
  const change = { change: "branch", id: task.id, branch: `lodge/${task.id}` } as const;
  await writeTaskChange(tx, project, LODGE, change, clock, false);
}
export async function placeTask(
  tx: Tx,
  project: string,
  writer: Writer,
  clock: Clock,
  task: Task,
  workflow: Workflow,
  step: string,
): Promise<void> {
  const at = stampOf(clock.now());
  const after: StepPosition = {
    task: task.id,
    kind: task.kind,
    step,
    entry: 1,
    entries: { [step]: 1 },
    since: at,
  };
  const move: StepMove = {
    task: task.id,
    from: null,
    to: step,
    entry: 1,
    basis: "reported",
    by: actorText(writer),
    reason: null,
    skipped: skippedBefore(workflow, step, {}),
    relayed: null,
    claims: [],
    rests: [],
    reverses: null,
    at,
  };
  await appendStep(tx, project, writer, at, { move, before: null, after });
  await branchPlan(tx, project, task, clock);
}
export async function appendWorkflow(
  tx: Tx,
  project: string,
  writer: Writer,
  at: string,
  text: string,
  workflow: Workflow,
): Promise<void> {
  const body = json({ kind: workflow.kind, text, workflow });
  await appendEvents(tx, project, actorText(writer), at, [
    { kind: WORKFLOW_SET, path: null, body, message: null },
  ]);
}
