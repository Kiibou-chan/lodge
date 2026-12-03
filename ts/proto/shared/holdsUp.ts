// What waits for the author, by what it holds up: each proposal of a plan with the rows, plans,
// and parts that cannot go on until she answers it, and what waits on those in turn.

import type { NeedOf } from "./planCalls.ts";

// One thing that is held up, why, and what is held up behind it.
export interface Follower {
  readonly id: string;
  readonly kind: "part" | "subpart" | "step";
  readonly name: string;
  // Why it waits on the thing above it.
  readonly why: "row" | NeedOf;
  readonly followers: readonly Follower[];
}
// A proposal that waits for the author, with everything it holds up.
export interface HeldUp {
  readonly project: string;
  // The proposal, as the waiting list knows it.
  readonly proposal: string;
  readonly followers: readonly Follower[];
  // How many things it holds up, at any depth.
  readonly count: number;
}

export const countOf = (followers: readonly Follower[]): number =>
  followers.reduce((sum, each) => sum + 1 + countOf(each.followers), 0);
