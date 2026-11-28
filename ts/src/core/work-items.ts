import { isId } from "./ids.ts";

// A work item's ID: k- for a task, a- for an artefact, r- for a session, then six characters.
export type WorkItemPrefix = "k" | "a" | "r";
const KINDS = { k: "task", a: "artefact", r: "session" } as const;
export type WorkItemKind = (typeof KINDS)[WorkItemPrefix];
export function isWorkItemId(prefix: WorkItemPrefix, text: string): boolean {
  return text.startsWith(`${prefix}-`) && isId(`d-${text.slice(2)}`);
}
export function isMachineId(text: string): boolean {
  return text.startsWith("m-") && isId(`d-${text.slice(2)}`);
}
export function workItemKind(id: string): WorkItemKind | null {
  const prefix = id[0] ?? "";
  if (!Object.hasOwn(KINDS, prefix)) return null;
  return isWorkItemId(prefix as WorkItemPrefix, id) ? KINDS[prefix as WorkItemPrefix] : null;
}
