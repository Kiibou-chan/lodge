// The parts of the project's roadmaps as a session reads them: each with its ID, where it stands,
// how far its planning is, and the lines of its contract.
import type { Listed } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";

export interface PartRead {
  readonly id: string;
  readonly name: string;
  // The name of the rework the part is a stage of, or "features".
  readonly roadmap: string;
  readonly standing: string;
  // How far the part's plan is, or "not started".
  readonly planning: string;
  readonly contract: readonly string[];
}

export function partsRead(events: readonly Listed[]): readonly PartRead[] {
  const planning = planningOf(events);
  return planning.roadmaps.list.flatMap((roadmap) =>
    planning.roadmaps.parts(roadmap.id).map((part) => ({
      id: part.id,
      name: planning.names.get(part.id) ?? "",
      roadmap: roadmap.kind === "features" ? "features" : roadmap.name,
      standing: part.state,
      planning: planning.plans.find((plan) => plan.of === part.id)?.state ?? "not started",
      contract: planning.contracts.get(part.id)?.lines.map((line) => line.text) ?? [],
    })),
  );
}
