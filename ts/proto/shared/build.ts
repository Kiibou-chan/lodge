// One build of a step as the server keeps it and the page reads it: what the builder did, called,
// and chose, and what lodge checked at each checkpoint.
import type { CodeRule } from "./codeRules.ts";
import type { Ran } from "./sessions.ts";

// tests: the tests of one thing of the shape are written and fail. thing: the thing is written.
// step: the step is done.
export type CheckpointKind = "tests" | "thing" | "step";
export const CHECKPOINT_KINDS: readonly CheckpointKind[] = ["tests", "thing", "step"];

// The checks that need no model, and those a model answers.
type PlainCheck =
  | "tests-run"
  | "test-first"
  | "in-shape"
  | "size"
  | "earlier-test-files"
  | "inside-folder"
  | "result-ran"
  | "as-planned";
export type JudgedCheck = "tests-judged" | "agreed" | "earlier-work" | "rules-choices";
export type CheckName = PlainCheck | JudgedCheck;
export const JUDGED_CHECKS: readonly JudgedCheck[] = [
  "tests-judged",
  "agreed",
  "earlier-work",
  "rules-choices",
];

// How a result is seen: its tests, a command and its output, or something to look at.
interface Shows {
  readonly kind: "tests" | "command" | "look";
  readonly command?: string;
  readonly steps?: readonly string[];
}
interface Dropped {
  readonly text: string;
  readonly why: string;
}
// One thing a check found. clash: a rule for code against a record or an answer of the author.
// hers: a choice of the builder that the author makes.
export interface Found {
  readonly id: string;
  readonly text: string;
  readonly about?: "clash" | "hers";
  // The choice a finding about the author's say is about.
  readonly choice?: string;
  // The rule for code a finding cites, by its ID.
  readonly rule?: string;
}
// One test the builder wrote, with the lines of the plan's contract it stands for, counted from 1.
export interface TestFor {
  readonly name: string;
  readonly lines: readonly number[];
}
// What a model call cost: tokens of every kind, and dollars where the command line says.
export interface Cost {
  readonly tokens: number | null;
  readonly dollars: number | null;
  // The model and effort the call ran with, where lodge started it.
  readonly ran?: Ran;
}

// One thing that happened in a build, in the order it happened.
export type BuildEntry = { readonly at: string } & (
  | { readonly kind: "began"; readonly step: string; readonly model: string }
  | { readonly kind: "read" | "write" | "search"; readonly path: string }
  | { readonly kind: "command"; readonly use: string; readonly command: string }
  | {
      readonly kind: "output";
      readonly use: string;
      readonly failed: boolean;
      readonly text: string;
    }
  | {
      readonly kind: "checkpoint";
      readonly id: string;
      readonly point: CheckpointKind;
      readonly thing: string | null;
      readonly own: boolean;
      readonly files: readonly string[];
      // The builder's answers to the findings of the round before, by the finding's ID.
      readonly answers: Readonly<Record<string, string>>;
      // 1 at the first call of a checkpoint, 2 at the call after its findings.
      readonly round: number;
      // At "tests": each test written, with the contract lines it stands for.
      readonly tests?: readonly TestFor[];
    }
  | {
      readonly kind: "check";
      readonly checkpoint: string;
      readonly check: CheckName;
      // What the check read, in one line.
      readonly read: string;
      readonly outcome: "passed" | "found" | "failed";
      readonly found: readonly Found[];
      readonly cost?: Cost;
    }
  | {
      readonly kind: "choice";
      readonly id: string;
      readonly text: string;
      readonly why: string;
      readonly area: string | null;
      readonly dropped: readonly Dropped[];
    }
  | {
      readonly kind: "result";
      readonly text: string;
      readonly shows: Shows;
      readonly unchecked: readonly string[];
    }
  | { readonly kind: "starts-with"; readonly command: string; readonly address: string }
  | { readonly kind: "tests-with"; readonly command: string }
  | { readonly kind: "cost"; readonly cost: Cost }
  | { readonly kind: "kept"; readonly item: string }
  | { readonly kind: "sent"; readonly item: string; readonly text: string }
);
export type Fresh = BuildEntry extends infer Each
  ? Each extends BuildEntry
    ? Omit<Each, "at">
    : never
  : never;

// Something of a build that waits for the author: a finding left after the builder's answer, or
// a choice in an area of hers.
export type Waiting =
  | {
      readonly kind: "finding";
      readonly id: string;
      readonly check: CheckName;
      readonly text: string;
      readonly about: Found["about"] | null;
      readonly answer: string | null;
    }
  | {
      readonly kind: "choice";
      readonly id: string;
      readonly text: string;
      readonly why: string;
      readonly area: string | null;
      readonly dropped: readonly Dropped[];
      // What a judge says the author would notice of the choice; null for a choice in her area.
      readonly noticed: string | null;
    };

// The plain reads, writes, and commands between two checkpoints, and a checkpoint with its checks.
export type Stretch =
  | { readonly kind: "plain"; readonly entries: readonly BuildEntry[] }
  | {
      readonly kind: "checkpoint";
      readonly entry: Extract<BuildEntry, { kind: "checkpoint" }>;
      readonly checks: readonly Extract<BuildEntry, { kind: "check" }>[];
    };

// One file the build wrote, against the shape of the code. shape: named in the shape for this
// step; own: of a thing the builder added; test: a test file; outside: none of these.
export interface Change {
  readonly path: string;
  readonly lines: number | null;
  readonly against: "shape" | "own" | "test" | "outside";
}

// A judge's finding that stands against what a check without a model keeps as it is, for the
// author to settle.
export interface Clash {
  readonly judged: Extract<Waiting, { kind: "finding" }>;
  readonly plain: { readonly check: CheckName; readonly text: string };
}

// A build as its page shows it.
export interface BuildView {
  readonly run: string;
  readonly step: { readonly id: string; readonly name: string; readonly plan: string };
  readonly model: string | null;
  readonly branch: string | null;
  readonly began: string;
  readonly ended: string | null;
  readonly outcome: "running" | "built" | "asks" | "failed" | "stopped";
  // What the builder is doing now, while it runs.
  readonly doing: string | null;
  // The builder's last message, as the fallback where it gave no result.
  readonly report: string | null;
  // What the judges cost as a share of the build, from 0 to 1; null where nothing was counted.
  readonly judging: number | null;
  readonly waiting: readonly Waiting[];
  readonly choices: readonly Extract<BuildEntry, { kind: "choice" }>[];
  readonly result: Extract<BuildEntry, { kind: "result" }> | null;
  // The checks of the last checkpoint.
  readonly checks: readonly Extract<BuildEntry, { kind: "check" }>[];
  readonly changes: readonly Change[];
  readonly stretches: readonly Stretch[];
  // How the project is started, and whether lodge runs it now: its address and what it wrote.
  readonly starts: { readonly command: string; readonly address: string } | null;
  readonly running: {
    readonly address: string;
    readonly output: string;
    readonly ended: boolean;
  } | null;
  // What the step works from: its records with their statements, and the rules for code in force
  // now; and the test files of earlier steps.
  readonly records: readonly { readonly id: string; readonly text: string }[];
  readonly rules: readonly CodeRule[];
  readonly earlierTests: readonly string[];
  readonly clashes: readonly Clash[];
}
