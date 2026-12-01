import type { Verdict } from "./chat.ts";
import { call } from "./client.ts";

// Whether an entry can be undone, why it cannot, or when it was.
type UndoState =
  | { readonly state: "open" }
  | { readonly state: "refused"; readonly why: string }
  | { readonly state: "done"; readonly at: string };
// What a line of the log names: a record, a part, a plan, a to-do, or an open point.
export interface LogRef {
  readonly kind: "record" | "part" | "plan" | "todo" | "point";
  readonly id: string;
  readonly title: string;
}
export type LogAction =
  | "add"
  | "replace"
  | "change"
  | "move"
  | "reorder"
  | "postpone"
  | "drop"
  | "restore"
  | "remove"
  | "accept"
  | "decline"
  | "confirm"
  | "thread"
  | "tick"
  | "stop"
  | "undo"
  | "check"
  | "turn";
// One thing that was done to a project, as its log lists it.
export interface LogEntry {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  readonly action: LogAction;
  // The words of the line, before the thing it was done to.
  readonly verb: string;
  readonly about?: LogRef;
  // The words after the thing, where the line has some.
  readonly tail?: string;
  // What was there before and is there now: a thing, or a few words.
  readonly before?: LogRef | string;
  readonly now?: LogRef | string;
  // Whether before and now are two wordings of one text, to be shown by their difference.
  readonly reworded?: boolean;
  // The runs of a roadmap's check that the line stands for, in order.
  readonly runs?: readonly Verdict[];
  // Absent for an entry of a kind that has no undo.
  readonly undo?: UndoState;
  // The single changes of a session's turn.
  readonly changes?: readonly LogEntry[];
}

// Everything done to a project, in the order it was done.
export const readLog = (project: string) => call<readonly LogEntry[]>("chat-log", { project });
export const undoEntry = (project: string, entry: string) => call("chat-undo", { project, entry });
