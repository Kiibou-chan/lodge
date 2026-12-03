import type { Compared } from "../../shared/runCompare.ts";
import type { RunsRead } from "../../shared/runCosts.ts";
import { call } from "./client.ts";

// What every run of a project ran with and cost; narrowed to a plan, a step, or one build.
export const readRuns = (
  project: string,
  only: { readonly plan?: string; readonly step?: string; readonly build?: string } = {},
) => call<RunsRead>("runs-read", { project, ...only });

// The builds of one step beside each other; without `a` and `b` the last two.
export const compareRuns = (project: string, step: string, a?: string, b?: string) =>
  call<Compared>("runs-compare", { project, step, a, b });
