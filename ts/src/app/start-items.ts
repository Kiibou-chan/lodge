import type { AgentKind, Task } from "#core";
import { Conflict, Forbidden, NotFound } from "./errors.ts";
import type { Actor } from "./ports.ts";

export type StartWaitReason = "no-runner" | "held";
export interface StartItem {
  // The sequence number of its run-start-waiting or run-start-flagged event, as text.
  readonly id: string;
  readonly kind: "start" | "started";
  readonly task: string;
  readonly agent: AgentKind;
  // "person" or an r- ID.
  readonly starter: string;
  // The root task of the asking chain.
  readonly root: string;
  // The started session, for "started".
  readonly session: string | null;
  // For "start".
  readonly reason: StartWaitReason | null;
  readonly at: string;
}
// The tasks of a project, as Tasks answers them.
export interface TasksOf {
  tasks(project: string): Promise<readonly Task[]>;
}
export type StartClose = "launched" | "dismissed" | "confirmed" | "stopped" | "ended";
// Start items of a project, written as work-item events that leave the tree's head where it is.
export interface StartItems {
  // A start waiting for the person; answers the item's ID. NotFound for no such project or task.
  wait(project: string, item: Omit<StartItem, "id" | "kind" | "session" | "at">): Promise<string>;
  // A session's start that acted at once, shown as started; answers the item's ID.
  flag(
    project: string,
    task: string,
    agent: AgentKind,
    starter: string,
    root: string,
    session: string,
  ): Promise<string>;
  // Close the open item id; false when no open item of the project has that ID.
  close(project: string, id: string, how: StartClose): Promise<boolean>;
  // The open items, oldest first.
  open(project: string): Promise<readonly StartItem[]>;
  // The open items starter asked for, oldest first.
  byStarter(project: string, starter: string): Promise<readonly StartItem[]>;
}
const ANSWERS = { dismissed: "start", confirmed: "started" } as const;
// The person closes a start item of a task assigned to them: dismissing a start, confirming a
// started one.
export async function answerStart(
  starts: StartItems,
  tasks: TasksOf,
  project: string,
  actor: Actor,
  id: string,
  how: keyof typeof ANSWERS,
): Promise<void> {
  if (actor.kind !== "person") throw new Forbidden("only the signed-in person answers a start");
  const item = (await starts.open(project)).find((i) => i.id === id);
  if (!item) throw new NotFound(`no open start item ${id} in project ${project}`);
  const assignee = (await tasks.tasks(project)).find((t) => t.id === item.task)?.assignee;
  if (assignee !== actor.name)
    throw new Forbidden(`only the assignee of ${item.task} answers this start`);
  if (item.kind !== ANSWERS[how])
    throw new Conflict(
      how === "dismissed"
        ? `${id} has started; confirm it or stop its session`
        : `${id} has not started; launch or dismiss it`,
    );
  if (!(await starts.close(project, id, how)))
    throw new NotFound(`no open start item ${id} in project ${project}`);
}
