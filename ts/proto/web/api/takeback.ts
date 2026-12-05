import type { TakeBackTarget } from "../../shared/planCalls.ts";
import type { Answer } from "./chat.ts";
import { call } from "./client.ts";

export type { TakeBackTarget };
// What taking a thing back would take, before anything is taken: the thing in words, what goes
// with it, the branches whose commits are set back, and why it cannot be taken back, if it cannot.
export interface Preview {
  readonly what: string;
  readonly also: readonly string[];
  readonly branches: readonly string[];
  readonly refused: string | null;
  readonly token: string;
}
// A taking back that was kept, and can be brought back or discarded.
export interface EarlierRun {
  readonly id: string;
  readonly at: string;
  readonly plan: string;
  readonly text: string;
  readonly also: readonly string[];
  // Whether commits of a branch are kept with it.
  readonly commits: boolean;
}
// The files a commit of a step changed, and its unified diff.
export interface Change {
  readonly commit: string;
  readonly branch: string;
  readonly at: string;
  readonly files: readonly { readonly status: string; readonly path: string }[];
  readonly diff: string;
}
// What a rewound planning chat gives back to the field: the words of the entry it went back to.
interface Rewound {
  readonly text: string;
  readonly answers: readonly Answer[];
}

export const previewTakeBack = (project: string, what: TakeBackTarget) =>
  call<Preview>("takeback-preview", { project, what });
// Takes a thing back, kept as an earlier run or discarded, and with `again` starts it anew.
export const takeBack = (
  project: string,
  what: TakeBackTarget,
  keep: boolean,
  again: boolean,
  token?: string,
) => call("takeback", { project, what, keep, again, token });
export const readEarlierRuns = (project: string) =>
  call<readonly EarlierRun[]>("takeback-runs", { project });
export const bringBack = (project: string, run: string) => call("takeback-bring", { project, run });
export const discardRun = (project: string, run: string) =>
  call("takeback-discard", { project, run });
// Takes a planning chat back to before one of the author's entries.
export const rewindPlanning = (project: string, thread: string, to: string) =>
  call<Rewound>("takeback-rewind", { project, thread, to });
export const readChanges = (project: string, step: string) =>
  call<readonly Change[]>("build-diff", { project, step });
