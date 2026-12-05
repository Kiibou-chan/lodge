import type { Building, BuildStage } from "../../../shared/building.ts";
import type { Building as Progress } from "../../api/builds.ts";

// Whether "Start building" shows: while no builder ran, and until the coordinator's first turn
// has begun, since that turn may end without starting one.
export const startShown = (stage: BuildStage, begun: boolean) => stage === "unbuilt" && !begun;

// The stopped merges of the parts a build's steps are in, which for a plan of subparts are not the
// plan's own part.
export const mergesOf = (merges: Progress["merges"], building: Pick<Building, "parts">) =>
  merges.filter((merge) => building.parts.includes(merge.part));
