import { type RunTask, runOf } from "../../../shared/run.ts";
import type { ChatView, Proposed } from "../chat/view.ts";

// The ID of the box at the top of a plan's page.
export const WAIT_BOX = "plan-wait";
// The ID of the head above it that carries a proposal's go.
export const WAIT_HEAD = "plan-wait-head";

// The proposal of a plan that waits for the author's go, which the box at the top of the plan's
// page carries, with the task of the plan's run it answers; null where none waits.
export function carriedBy(chat: ChatView, of: string) {
  const task = runOf(chat.planning, of)?.tasks.find(
    (each): each is RunTask & { readonly level: "contract" | "plan" | "shape" } =>
      each.state === "waits" && each.level !== "questions",
  );
  const proposal = chat.items.find(
    (item): item is Proposed =>
      item.kind === "action" && item.id === task?.proposal && item.state === "asks",
  );
  return task && proposal ? { task, proposal } : null;
}
