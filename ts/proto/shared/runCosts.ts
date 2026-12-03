// What every model run of a project ran with and cost, in one shape, whichever session it was:
// a turn of the project's chat or of a plan's chat, a builder, a judge of a build, a check of what
// a session wrote, or the agent that merges a part.

export type RunKind = "chat" | "planning" | "building" | "judging" | "checking" | "merging";
export const RUN_KINDS: readonly RunKind[] = [
  "chat",
  "planning",
  "building",
  "judging",
  "checking",
  "merging",
];

// One run as it is noted once it ends.
export interface RunNote {
  readonly id: string;
  readonly kind: RunKind;
  // When it ended.
  readonly at: string;
  // The plan it worked on, the step, and the build it belongs to, where it had one.
  readonly plan: string | null;
  readonly step: string | null;
  readonly build: string | null;
  // What it was about in a word, such as the check a judge ran or the part a merge was of.
  readonly about: string | null;
  readonly model: string | null;
  // Null is the command line's own default.
  readonly effort: string | null;
  readonly tokens: number | null;
  readonly dollars: number | null;
}

// A run as it is read: with the part its plan is in.
export interface RunRead extends RunNote {
  readonly part: string | null;
}

// What the runs of a project, a plan, or a step cost, with the names to label them by.
export interface RunsRead {
  readonly runs: readonly RunRead[];
  readonly names: Readonly<Record<string, string>>;
}

// The tokens and dollars of some runs; a sum is null where none of them says.
export interface Sum {
  readonly tokens: number | null;
  readonly dollars: number | null;
  readonly runs: number;
}
const plus = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : a + b);
export const sumOf = (runs: readonly RunNote[]): Sum =>
  runs.reduce<Sum>(
    (sum, run) => ({
      tokens: plus(sum.tokens, run.tokens),
      dollars: plus(sum.dollars, run.dollars),
      runs: sum.runs + 1,
    }),
    { tokens: null, dollars: null, runs: 0 },
  );
