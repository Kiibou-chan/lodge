import type { BuildView } from "../../shared/build.ts";
import { call } from "./client.ts";

// One build of a step, as its page shows it.
export const readBuild = (project: string, run: string) =>
  call<BuildView>("build-view", { project, run });
// The author keeps findings or choices as they are.
export const keepItems = (project: string, run: string, items: readonly string[]) =>
  call("build-keep", { project, run, items });
// The author sends findings or choices back to a builder with one note for all of them.
export const sendItems = (project: string, run: string, items: readonly string[], text: string) =>
  call("build-send", { project, run, items, text });
// lodge runs what the result says shows the step: its command, or the tests.
export interface Tried {
  readonly command: string;
  readonly code: number | null;
  readonly output: string;
  readonly timedOut: boolean;
}
export const tryResult = (project: string, run: string) =>
  call<Tried>("build-try", { project, run });
// lodge starts the project with its start command, and stops it again.
export const startProject = (
  project: string,
  run: string,
  start: NonNullable<BuildView["starts"]>,
) => call("project-start", { project, run, ...start });
export const stopProject = (project: string) => call("project-stop", { project });
