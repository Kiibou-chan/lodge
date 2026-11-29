import {
  type AgentKind,
  agentRoleProblem,
  isStepName,
  isWorkItemId,
  MODES,
  type Task,
} from "#core";
import { Conflict, Forbidden, LodgeError, NotFound } from "./errors.ts";
import type { Actor } from "./ports.ts";

export type StartWaitReason = "no-runner" | "held";
export interface StartItem {
  // The sequence number of its run-start-waiting or run-start-flagged event, as text.
  readonly id: string;
  readonly kind: "start" | "started";
  readonly task: string;
  readonly agent: AgentKind;
  // "person", "lodge", or an r- ID.
  readonly starter: string;
  // The root task of the asking chain.
  readonly root: string;
  // The started session, for "started".
  readonly session: string | null;
  // For "start".
  readonly reason: StartWaitReason | null;
  // The person the item is for: the task's assignee when the item was written.
  readonly person: string;
  readonly at: string;
  // For a step run, the step it is for and the role of that step's acts when it was asked for;
  // both null for a plain start.
  readonly step: string | null;
  readonly role: string | null;
  // The workflow entry offered by Lodge; absent on older or manually requested items.
  readonly entry?: number | null;
}
type ItemStep = Partial<Pick<StartItem, "step" | "role">>;
// What a caller supplies for a waiting start.
export type StartRequest = Omit<
  StartItem,
  "id" | "kind" | "session" | "person" | "at" | "step" | "role"
> &
  ItemStep;
export type StartFields = Omit<StartItem, "id" | "kind" | "person" | "at" | "step" | "role"> &
  ItemStep;
// The supplied fields of a start item, field by field; a LodgeError for a starter, root, task, or
// session that is not an ID of its kind, an agent kind lodge does not know, or a reason that is not
// one of the waiting reasons (a started item has none), or a step and role that are not both names
// or both null.
export function startFields(
  kind: StartItem["kind"],
  given: StartFields,
): Omit<StartItem, "id" | "kind" | "person" | "at"> {
  const { task, agent, starter, root, session, reason } = given;
  if (given.entry != null && (!Number.isSafeInteger(given.entry) || given.entry < 1))
    throw new LodgeError("a start item entry is a positive whole number");
  const step = given.step ?? null,
    role = given.role ?? null;
  if (
    step === null
      ? role !== null
      : role === null || !isStepName(step) || agentRoleProblem(role) !== null
  )
    throw new LodgeError("a start item names both its step and its role, or neither");
  if (
    !(
      isWorkItemId("r", starter) ||
      ((starter === "person" || starter === "lodge") && kind === "start")
    ) ||
    !isWorkItemId("k", root) ||
    !isWorkItemId("k", task) ||
    (kind === "start" ? session !== null : !isWorkItemId("r", session ?? ""))
  )
    throw new LodgeError(
      "a start item names its starter, task, root task, and session by their IDs",
    );
  if (typeof agent !== "string" || !Object.hasOwn(MODES, agent))
    throw new LodgeError("a start item names claude-code, codex, or cloud as its agent");
  if (kind === "start" ? reason !== "no-runner" && reason !== "held" : reason !== null)
    throw new LodgeError(
      "a waiting start is held or waits for a runner; a started one has no reason",
    );
  return {
    task,
    agent,
    starter,
    root,
    session,
    reason,
    step,
    role,
    ...(given.entry === undefined ? {} : { entry: given.entry }),
  };
}
// The tasks of a project, as Tasks answers them.
export interface TasksOf {
  tasks(project: string): Promise<readonly Task[]>;
}
export type StartClose = "launched" | "dismissed" | "confirmed" | "stopped" | "ended";
// Start items of a project, written as work-item events that leave the tree's head where it is.
export interface StartItems {
  // A start waiting for the person; answers the item's ID. NotFound for no such project or task.
  // The item is for the task's assignee; Conflict for a task with no assignee.
  wait(project: string, item: StartRequest): Promise<string>;
  // A session's start that acted at once, shown as started; answers the item's ID.
  flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
    step?: ItemStep,
  ): Promise<string>;
  // Close the open item id, as by when given; false when no open item of the project has that ID.
  close(project: string, id: string, how: StartClose, by?: Actor): Promise<boolean>;
  // Whether this task, step, and entry has an offer the person dismissed.
  dismissed(project: string, task: string, step: string, entry: number): Promise<boolean>;
  // The open items, oldest first.
  open(project: string): Promise<readonly StartItem[]>;
  // The open items starter asked for, oldest first.
  byStarter(project: string, starter: string): Promise<readonly StartItem[]>;
}
const ANSWERS = { dismissed: "start", confirmed: "started" } as const;
// The open item id when actor is the person it is for; Forbidden for anyone else, NotFound for
// no open item of that ID.
export async function openItemFor(
  starts: StartItems,
  project: string,
  actor: Actor,
  id: string,
): Promise<StartItem> {
  if (actor.kind !== "person") throw new Forbidden("only the signed-in person answers a start");
  const item = (await starts.open(project)).find((i) => i.id === id);
  if (!item) throw new NotFound(`no open start item ${id} in project ${project}`);
  if (item.person !== actor.name) throw new Forbidden(`only ${item.person} answers this start`);
  return item;
}
// The person closes a start item that is for them: dismissing a start, confirming a started one.
export async function answerStart(
  starts: StartItems,
  project: string,
  actor: Actor,
  id: string,
  how: keyof typeof ANSWERS,
): Promise<void> {
  const item = await openItemFor(starts, project, actor, id);
  if (item.kind !== ANSWERS[how])
    throw new Conflict(
      how === "dismissed"
        ? `${id} has started; confirm it or stop its session`
        : `${id} has not started; launch or dismiss it`,
    );
  if (!(await starts.close(project, id, how, actor)))
    throw new NotFound(`no open start item ${id} in project ${project}`);
}
