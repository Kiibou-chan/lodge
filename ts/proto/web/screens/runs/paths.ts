import { projectPath } from "../../state/scope.ts";

export const runsPath = (project: string) => projectPath("runs", project);
// The builds of one step beside each other.
export const comparePath = (project: string, step: string) =>
  projectPath("runs", project, `/step/${step}`);
