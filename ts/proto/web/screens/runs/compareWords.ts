import type { BuildRun } from "../../../shared/runCompare.ts";
import { ranWords } from "../../../shared/sessions.ts";

export const buildName = (builds: readonly BuildRun[], run: string) =>
  `Build ${builds.findIndex((each) => each.run === run) + 1}`;

// How a build came about, as one line.
export function cameWords(builds: readonly BuildRun[], build: BuildRun): string {
  const before = builds[builds.indexOf(build) - 1];
  if (build.came.kind === "first" || !before) return "The first build of the step.";
  const name = buildName(builds, before.run);
  if (build.came.kind === "sent-back") return `You sent ${name} back: “${build.came.text}”`;
  return before.takenBack === null
    ? `Started again after ${name} stopped.`
    : `Run again after ${name} was taken back.`;
}

export const OUTCOME: Readonly<Record<BuildRun["outcome"], string>> = {
  running: "Building now",
  built: "Built",
  asks: "The builder asked you",
  failed: "Stopped without building the step",
  stopped: "Stopped",
};

export const ranLine = (build: BuildRun) =>
  build.ran === null ? "Model not noted" : ranWords(build.ran);

export function takenWords(build: BuildRun): string | null {
  if (build.takenBack === "kept") return "Taken back, and kept to bring back";
  if (build.takenBack === "discarded") return "Taken back, and discarded";
  return null;
}
