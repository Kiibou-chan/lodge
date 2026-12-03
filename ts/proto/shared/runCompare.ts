// The builds of one step beside each other: what each ran with, cost, wrote, and what its checks
// found, and the diff from one to the other.
import type { CheckName } from "./build.ts";
import type { Sum } from "./runCosts.ts";
import type { Ran } from "./sessions.ts";

// How a build came about: the first, after the author sent the step back with a note, or after
// the build before it was taken back.
export type Came =
  | { readonly kind: "first" }
  | { readonly kind: "sent-back"; readonly text: string }
  | { readonly kind: "again" };

// One check at the build's last checkpoint, with what it found.
export interface CheckFound {
  readonly check: CheckName;
  readonly outcome: "passed" | "found" | "failed";
  readonly found: readonly string[];
}

export interface BuildRun {
  readonly run: string;
  readonly at: string;
  readonly came: Came;
  readonly ran: Ran | null;
  readonly outcome: "running" | "built" | "asks" | "failed" | "stopped";
  // The builder's and the judges' runs together.
  readonly cost: Sum;
  readonly commit: string | null;
  readonly files: readonly string[];
  readonly checks: readonly CheckFound[];
  // Findings over every checkpoint of the build.
  readonly findings: number;
  // Whether it was taken back, and whether its commits are kept to bring back.
  readonly takenBack: "kept" | "discarded" | null;
}

export interface Compared {
  readonly step: { readonly id: string; readonly name: string; readonly plan: string | null };
  readonly builds: readonly BuildRun[];
  // The two builds compared, by run, and the diff from the first to the second of the files either
  // wrote; null where one has no commit or git cannot read it.
  readonly a: string | null;
  readonly b: string | null;
  readonly diff: string | null;
}
