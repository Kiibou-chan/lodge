import { projectPath } from "../../state/scope.ts";

export const runsPath = (project: string) => projectPath("board", project, "/cost");
// The builds of one step beside each other.
export const comparePath = (project: string, step: string) =>
  projectPath("board", project, `/cost/step/${step}`);
