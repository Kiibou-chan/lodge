import type { RoadmapInfo, RoadmapState } from "../../../shared/roadmaps.ts";

// A roadmap as its button and its heading name it.
export const roadmapName = (roadmap: RoadmapInfo) =>
  roadmap.kind === "features" ? "Features" : `Rework: ${roadmap.name}`;

// What the parts of a roadmap are called, one and several.
export const partNouns = (roadmap: RoadmapInfo) =>
  roadmap.kind === "features" ? (["part", "parts"] as const) : (["stage", "stages"] as const);

// How far a rework is, and what that means for building the features.
export const REWORK_STATES: Readonly<Record<RoadmapState, string>> = {
  draft:
    "Its stages wait for your approval. Building the features continues until you approve them.",
  going:
    "In progress. Building the features is held until each stage is built or dropped; planning them continues.",
  done: "Finished: every stage is built. Building the features continues.",
};

// What the features' roadmap, and each place a build of a feature would start, says while a
// rework holds their building.
export const heldWords = (rework: RoadmapInfo) =>
  `Building the features is held while the rework “${rework.name}” is in progress. Planning continues.`;
