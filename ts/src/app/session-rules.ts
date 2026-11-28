import type { Task } from "#core";
import type { Actor } from "./ports.ts";

// Whether actor may write to task, created by the session creator or by no session (null): a
// session to its own task and the children it created under it, any other actor to any task.
export function ownTask(
  actor: Actor,
  task: Pick<Task, "id" | "parent">,
  creator: string | null,
): boolean {
  if (actor.kind === "person" || actor.session === null) return true;
  const { id, task: own } = actor.session;
  return task.id === own || (task.parent === own && creator === id);
}
// Whether actor may record a session of agent on task started by hand: a person or a project
// token, not a session; launches are startRules.
export function mayRecordSession(actor: Actor, _task: Task, _agent: string): boolean {
  return actor.kind === "person" || actor.session === null;
}
// Whether actor may report on a session lodge placed as placement, null for one recorded by hand:
// a project token only on a live cloud placement, since every cloud session of an environment
// holds that token and shows only its session ID, while a local session has a token of its own.
export function mayReportOn(
  actor: Actor,
  placement: { readonly kind: string; readonly live: boolean } | null,
): boolean {
  if (actor.kind === "person" || actor.session !== null || placement === null) return true;
  return placement.kind === "cloud" && placement.live;
}
