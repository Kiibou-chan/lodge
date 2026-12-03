import type { RunsRead } from "../../shared/runCosts.ts";
import { call } from "./client.ts";

// What every run of a project ran with and cost; narrowed to a plan, a step, or one build.
export const readRuns = (
  project: string,
  only: { readonly plan?: string; readonly step?: string; readonly build?: string } = {},
) => call<RunsRead>("runs-read", { project, ...only });
