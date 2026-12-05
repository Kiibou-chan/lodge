import type { Building } from "../../../shared/building.ts";

interface Chip {
  readonly text: string;
  readonly tone?: string;
  readonly done?: true;
}

// How far the build of a plan is, as the roadmap's chip and the build page say it; empty where
// the plan has no build.
export function buildChip(building: Building | null): Chip {
  if (building === null) return { text: "" };
  if (building.stage === "built") return { text: "Built", done: true };
  if (building.stage === "unbuilt") return { text: "Planned, not built" };
  const count = `Building: ${building.built} of ${building.total} ${building.total === 1 ? "step" : "steps"} built`;
  if (building.waitsForYou === null) return { text: count };
  return {
    text: `${count}; waits for your ${building.waitsForYou}`,
    tone: "question",
  };
}
