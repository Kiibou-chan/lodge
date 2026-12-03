import type { BuildView, CheckName, CheckpointKind } from "../../../shared/build.ts";
import { projectPath } from "../../state/scope.ts";

// The page of one build of a step.
export const buildPath = (project: string, step: string, run: string) =>
  projectPath("board", project, `/build/${step}/${run}`);

// A builder's last message without its first word, BUILT or ASKS, which says how it ended.
export const reportBody = (text: string) => text.replace(/^(BUILT|ASKS)\s*\n?/u, "").trim() || text;

// What each check asks, as a heading of its line.
export const CHECK_WORDS: Readonly<Record<CheckName, string>> = {
  "tests-run": "The tests, run by lodge",
  "test-first": "Tests written before the code",
  "in-shape": "Files in the shape of the code",
  size: "File length",
  "earlier-test-files": "Tests of earlier steps unchanged",
  "inside-folder": "Commands kept to the folder",
  "result-ran": "What the result shows was run",
  "as-planned": "Planned against built",
  "tests-judged": "The tests stand for what was agreed",
  agreed: "Against what was agreed",
  "earlier-work": "Against earlier work",
  "rules-choices": "Rules for code and choices",
};
export const OUTCOME_WORDS: Readonly<
  Record<"passed" | "found" | "failed", { readonly text: string; readonly tone?: string }>
> = {
  passed: { text: "Nothing found" },
  found: { text: "Found something", tone: "question" },
  failed: { text: "Could not be checked", tone: "flag" },
};

// A checkpoint as the builder reported it.
export function pointWords(point: CheckpointKind, thing: string | null, round: number): string {
  const name = thing ? `“${thing}”` : "";
  const said =
    point === "tests"
      ? `Tests of ${name} written, and failing`
      : point === "thing"
        ? `${name} written`
        : "The step is done";
  return round > 1 ? `${said}, after the findings` : said;
}

export const BUILD_WORDS: Readonly<Record<BuildView["outcome"], string>> = {
  running: "Building now",
  built: "Built",
  asks: "The builder asks you",
  failed: "The builder stopped without building the step",
  stopped: "Stopped",
};

// How long a build took, in minutes and seconds.
export function took(from: string, to: string | null): string | null {
  if (to === null) return null;
  const seconds = Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / 1000));
  return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}
