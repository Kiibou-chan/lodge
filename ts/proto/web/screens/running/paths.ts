import type { Lane } from "../../api/lanes.ts";
import { chatPath, planningPath, planPagePath } from "../../parts/taskPaths.ts";

// The page of a lane's session: the project's chat, a plan's chat, or, for a builder, its plan's
// page until a build has a page of its own.
export function lanePath(lane: Lane): string {
  if (lane.of === null) return chatPath(lane.project);
  if (lane.kind === "planning") return planningPath(lane.project, lane.of);
  return planPagePath(lane.project, lane.of);
}
