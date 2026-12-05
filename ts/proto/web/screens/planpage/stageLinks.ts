import { stepPagePath } from "../../parts/taskPaths.ts";

// The step of a plan that holds a row of its steps, and the place of the row on that page.
export const rowHref = (project: string, of: string, row: string) =>
  `${stepPagePath(project, of, "plan")}#row-${row}`;
// The step of a plan that holds a line of its contract, and the place of the line on that page.
export const lineHref = (project: string, of: string, line: number) =>
  `${stepPagePath(project, of, "contract")}#line-${line}`;
