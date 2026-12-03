// A project's log along a time line: what was done, the points the author can go back to, and,
// before anything is taken back, the tree of what goes with it.
import type { TakeBackTarget } from "./planCalls.ts";

// One line of the log. `target` is how it is taken back with what was built on it, where it
// can be; `undo` where it has an undo of its own instead.
export interface TimelineEntry {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  readonly text: string;
  readonly target: TakeBackTarget | null;
  readonly undo: boolean;
  // Whether a taking back hides it now.
  readonly gone: boolean;
  // The single changes of a session's turn.
  readonly changes: readonly {
    readonly id: string;
    readonly text: string;
    readonly target: TakeBackTarget | null;
  }[];
}
// An entry of the author's that a chat can go back to: the project's chat, or a plan's.
export interface BackPoint {
  readonly id: string;
  readonly at: string;
  readonly thread: string | null;
  readonly chat: string;
  readonly text: string;
}
export interface Timeline {
  readonly entries: readonly TimelineEntry[];
  readonly back: readonly BackPoint[];
}

// What going back takes: a thing as piece of a plan, a plan's chat from her entry on, or the
// project's chat from her message on.
export type GoBack = TakeBackTarget | { readonly kind: "chat"; readonly to: string };

// One thing that goes, under the thing it goes with; null at the top.
export interface Branch {
  readonly key: string;
  readonly text: string;
  readonly parent: string | null;
}
export interface GoBackTree {
  readonly what: string;
  readonly tree: readonly Branch[];
  readonly refused: string | null;
  // Whether what goes can be kept as an earlier run; a chat that goes back is not kept.
  readonly keeps: boolean;
}
