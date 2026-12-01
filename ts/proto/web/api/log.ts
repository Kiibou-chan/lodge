import { call } from "./client.ts";

// Whether an entry can be undone, why it cannot, or when it was.
type UndoState =
  | { readonly state: "open" }
  | { readonly state: "refused"; readonly why: string }
  | { readonly state: "done"; readonly at: string };
// One thing that was done to a project, as its log lists it.
export interface LogEntry {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  readonly text: string;
  // The record or the task the entry is about.
  readonly record?: string;
  readonly task?: string;
  // Absent for an entry of a kind that has no undo.
  readonly undo?: UndoState;
  // The single changes of a session's turn.
  readonly changes?: readonly LogEntry[];
}

// Everything done to a project, in the order it was done.
export const readLog = (project: string) => call<readonly LogEntry[]>("chat-log", { project });
export const undoEntry = (project: string, entry: string) => call("chat-undo", { project, entry });
