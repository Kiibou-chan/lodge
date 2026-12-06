import { stepPagePath } from "../../parts/taskPaths.ts";
import { projectPath } from "../../state/scope.ts";

// The step of a plan that holds a row of its steps, and the place of the row on that page.
export const rowHref = (project: string, of: string, row: string) =>
  `${stepPagePath(project, of, "plan")}#row-${row}`;
// The step of a plan that holds a line of its contract, and the place of the line on that page.
export const lineHref = (project: string, of: string, line: number) =>
  `${stepPagePath(project, of, "contract")}#line-${line}`;
// The page of a plan's questions and decisions, and of what its session read.
export const decisionsPath = (project: string, of: string) =>
  projectPath("chat", project, `/planning/${of}/plan/decisions`);
