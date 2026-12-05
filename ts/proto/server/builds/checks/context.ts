// What the checks of one checkpoint read: the build so far, the step with its plan, and what
// earlier steps left.
import type { BuildEntry, CheckName, Found } from "../../../shared/build.ts";
import type { CodeRule } from "../../../shared/codeRules.ts";

export type CheckpointEntry = Extract<BuildEntry, { kind: "checkpoint" }>;
export interface Context {
  readonly project: string;
  readonly signal?: AbortSignal;
  readonly folder: string;
  readonly point: CheckpointEntry;
  // The build's entries up to and with the checkpoint.
  readonly entries: readonly BuildEntry[];
  // The files of the shape of the code with a thing this step writes, and the names of those things.
  readonly shape: readonly { readonly path: string; readonly things: readonly string[] }[];
  // The things of the shape that need no checkpoint of their own: tests and data.
  readonly unchecked: readonly string[];
  // The checkpoints of earlier builds of this step.
  readonly earlierPoints: readonly CheckpointEntry[];
  // The test files that builds of earlier steps named at their checkpoints.
  readonly earlierTests: readonly string[];
  readonly testCommand: string | null;
  // The step and run that the checkpoint is of, where a request for approval is shown.
  readonly build?: { readonly step: string; readonly run: string };
  readonly row: { readonly name: string; readonly text: string; readonly shows: string };
  readonly contract: readonly string[];
  // The rows of the same plan after this one.
  readonly later: readonly string[];
  // What earlier steps built, as their builders said it.
  readonly earlier: readonly string[];
  // The statements of the records the step builds, and what the author wrote to its builders.
  readonly records: readonly string[];
  readonly answers: readonly string[];
  readonly rules: readonly CodeRule[];
  // The findings of the round before at this checkpoint, with the builder's answer to each.
  readonly before: readonly {
    readonly check: CheckName;
    readonly found: Found;
    readonly answer: string | null;
  }[];
}

// Every file the build wrote so far, by a write or as named at a checkpoint.
export const writtenIn = (entries: readonly BuildEntry[]): readonly string[] => [
  ...new Set(
    entries.flatMap((entry) =>
      entry.kind === "write" ? [entry.path] : entry.kind === "checkpoint" ? entry.files : [],
    ),
  ),
];

export const checkpointsIn = (entries: readonly BuildEntry[]) =>
  entries.filter((entry): entry is CheckpointEntry => entry.kind === "checkpoint");
// The files named at a build's "tests" checkpoints: of one thing, or of all where `thing` is absent.
export const testsOf = (entries: readonly BuildEntry[], thing?: string | null) =>
  checkpointsIn(entries)
    .filter((entry) => entry.point === "tests" && (thing === undefined || entry.thing === thing))
    .flatMap((entry) => entry.files);

// The test files that builds of other steps named at their checkpoints, from every entry of a
// project.
export function earlierTestsOf(
  all: readonly (BuildEntry & { readonly run: string })[],
  step: string,
): readonly string[] {
  const steps = new Map<string, string>();
  for (const entry of all) if (entry.kind === "began") steps.set(entry.run, entry.step);
  return [...new Set(testsOf(all.filter((entry) => steps.get(entry.run) !== step)))];
}

const TEST_PATH =
  /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$|(^|\/)test_[^/]+$|_test\.[a-z]+$/u;
// Whether a file is a test: by its name, or as named at a "tests" checkpoint of the build.
export const testerOf = (entries: readonly BuildEntry[]) => {
  const named = new Set(testsOf(entries));
  return (path: string) => named.has(path) || TEST_PATH.test(path);
};

// The checkpoints that earlier builds of a step called, from every entry of a project.
export function earlierPointsOf(
  all: readonly (BuildEntry & { readonly run: string })[],
  step: string,
  run: string,
): readonly CheckpointEntry[] {
  const runs = new Set(
    all.flatMap((entry) => (entry.kind === "began" && entry.step === step ? [entry.run] : [])),
  );
  return checkpointsIn(all.filter((entry) => entry.run !== run && runs.has(entry.run)));
}
// A thing's name as two places may write it: without its brackets and what is in them.
export const plainName = (name: string | null): string => (name ?? "").replace(/\(.*$/s, "").trim();
