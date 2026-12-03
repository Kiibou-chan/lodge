import { call } from "./client.ts";

// How the building of a project's plans stands: the builder that runs, whether the ready steps
// are built one after another without a further start, and where the project is built.
export interface Building {
  readonly running: {
    readonly step: string;
    readonly since: string;
    // What the builder is doing right now.
    readonly status: string;
  } | null;
  readonly going: boolean;
  readonly folder: string | null;
  // Whether builders are real here; without it nothing can be built.
  readonly live: boolean;
}
export const readBuilding = (project: string) => call<Building>("build-read", { project });
// Builds one step, or without one every step that is ready, one after another.
export const startBuilding = (project: string, step: string | null) =>
  call("build-start", { project, step });
export const stopBuilding = (project: string) => call("build-stop", { project });
// Sends a step back to a builder with what to change, or answers what its builder asked.
export const sendBack = (project: string, step: string, text: string) =>
  call("build-back", { project, step, text });
// Says that a step that waits for the person's look is right.
export const acceptStep = (project: string, step: string) => call("build-ok", { project, step });
