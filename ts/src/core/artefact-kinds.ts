export const ArtefactKind = {
  MOCK: "mock",
  REPORT: "report",
  REVIEW: "review",
  BRIEF: "brief",
  PLAN: "plan",
  OTHER: "other",
} as const;
export type ArtefactKind = (typeof ArtefactKind)[keyof typeof ArtefactKind];
