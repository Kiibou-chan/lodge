// The calls that give a project more than one roadmap and take a built part up again, as both
// sides keep them in a chat's list.

// features: the roadmap of what the project is for, which every project has. rework: a
// refactoring or cleanup of the code as it is, cut into stages, which lives beside it.
export type RoadmapKind = "features" | "rework";
// The ID of the roadmap of the features: a part or a roadmap proposal that names no roadmap is
// on it, as every one written before there were other roadmaps.
export const FEATURES = "";

export type RoadmapCall =
  // The session named a further roadmap; the event's ID names it from then on.
  | {
      readonly tool: "roadmap-new";
      // What kind of roadmap it is; the field is not "kind", which every event has already.
      readonly type: "rework";
      readonly name: string;
      // One sentence on what the rework makes better.
      readonly text: string;
    }
  // A built part was taken up again: a new round of its contract, plan, shape of the code, and
  // building starts from what is built. `text` is what the round is for.
  | { readonly tool: "part-again"; readonly part: string; readonly text: string };
