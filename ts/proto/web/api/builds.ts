import { call } from "./client.ts";

// How the building of a project's plans stands: the builders that run, and where the project is
// built.
interface Run {
  readonly step: string;
  readonly since: string;
  // What the builder is doing right now.
  readonly status: string;
}
// A part's merge into the folder's branch that stopped: on a conflict, or before it started.
interface Stopped {
  readonly part: string;
  readonly outcome: "conflict" | "refused";
  readonly text: string;
  readonly files: readonly string[];
  // What the merging agent said where it could not resolve the conflict.
  readonly agent: { readonly text: string } | null;
}
export interface Building {
  // The first builder that runs, and every builder: one in each part at most.
  readonly running: Run | null;
  readonly runs: readonly Run[];
  readonly merges: readonly Stopped[];
  readonly folder: string | null;
  // Whether builders are real here; without it nothing can be built.
  readonly live: boolean;
}
export const readBuilding = (project: string) => call<Building>("build-read", { project });
// Starts the build of a finished plan: its coordinator's first turn begins.
export const startBuild = (project: string, of: string) =>
  call("chat-build-start", { project, of });
// Stops every builder of a plan.
export const stopPlanBuilders = (project: string, of: string) =>
  call("build-stop", { project, of });
// Stops the builder of a step's part, or without a step every builder.
export const stopBuilding = (project: string, step: string | null, run?: string) =>
  call("build-stop", { project, step, run });
// Tries again the merge of a part that stopped.
export const mergeAgain = (project: string, part: string) => call("build-merge", { project, part });
// Sends a step back to a builder with what to change, or answers what its builder asked.
export const sendBack = (project: string, step: string, text: string, run?: string) =>
  call("build-back", { project, step, text, run });
// Says that a step that waits for the person's look is right.
export const acceptStep = (project: string, step: string, run?: string) =>
  call("build-ok", { project, step, run });
