import type { Task } from "#core";
import type { Actor } from "./ports.ts";

// Whether actor may write to task: a session to its own task and the children under it, any
// other actor of the project to any task.
export function ownTask(actor: Actor, task: Pick<Task, "id" | "parent">): boolean {
  if (actor.kind === "person" || actor.session === null) return true;
  return task.id === actor.session.task || task.parent === actor.session.task;
}
// Whether actor may start a session of agent on task; a person only, until build step 4.
export function mayStart(actor: Actor, _task: Task, _agent: string): boolean {
  return actor.kind === "person";
}
