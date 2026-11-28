import { isId } from "./ids.ts";

// A work item's ID: k- for a task, a- for an artefact, r- for a session, then six characters.
export type WorkItemPrefix = "k" | "a" | "r";
export function isWorkItemId(prefix: WorkItemPrefix, text: string): boolean {
  return text.startsWith(`${prefix}-`) && isId(`d-${text.slice(2)}`);
}
