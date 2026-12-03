// What git holds of a project's building, as the server reads it from the chat's list: a lane for
// each part's branch with a commit per step, its merges into the folder's branch, and the runs
// that were taken back and kept. `order` places each thing in time across all lanes, from 0.
import type { Merged } from "./planCalls.ts";

export interface LaneCommit {
  readonly order: number;
  readonly step: string;
  // The step's name, a full sentence at times.
  readonly name: string;
  readonly commit: string;
  readonly at: string;
}
export interface LaneMerge {
  readonly order: number;
  readonly at: string;
  readonly outcome: Merged;
  readonly text: string;
  readonly files: readonly string[];
}
// A run that was taken back and kept: its commits stay reachable beside the lane, forking after
// the lane's `after` first commits.
export interface KeptLane {
  readonly run: string;
  readonly order: number;
  readonly at: string;
  readonly text: string;
  readonly after: number;
  readonly commits: readonly LaneCommit[];
}
export interface Lane {
  readonly part: string;
  readonly name: string;
  readonly branch: string;
  readonly commits: readonly LaneCommit[];
  readonly merges: readonly LaneMerge[];
  readonly kept: readonly KeptLane[];
  // The commits made after the last merge that went through.
  readonly unmerged: number;
  // Whether the last merge stopped, so that it can be tried again.
  readonly stopped: boolean;
}
export interface GitLanes {
  readonly lanes: readonly Lane[];
  // How many places in time the lanes use.
  readonly length: number;
}
