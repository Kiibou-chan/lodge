import type { Plan, Planning } from "../../../shared/plans.ts";
import type { RoadmapInfo } from "../../../shared/roadmaps.ts";
import { type Building, startBuilding } from "../../api/builds.ts";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { NOT_LIVE, NoFolder, StartAll } from "../plan/BuildStart.tsx";
import { builtSteps } from "../plan/words.ts";
import { heldWords } from "../roadmap/roadmapWords.ts";

// How many steps of a plan wait for her start: ready, with no builder at work in the plan and
// none that goes on to them by itself; 0 where none waits.
export function readyToStart(planning: Planning, plan: Plan, building: Building | null): number {
  if (plan.state !== "building" || !building || building.going) return 0;
  const steps = builtSteps(planning.plans, plan);
  if (building.runs.some((run) => steps.some((step) => step.id === run.step))) return 0;
  return steps.filter((step) => step.state === "ready").length;
}

interface Props {
  readonly project: string;
  readonly ready: number;
  readonly building: Building;
  // The rework that holds the building of this plan's part; null where nothing does.
  readonly held: RoadmapInfo | null;
  readonly onChanged: () => void;
}
// In the box at the top of a plan's page: that its steps are ready to build, with the start the
// roadmap has too; or why nothing can start here.
export function WaitBuild({ project, ready, building, held, onChanged }: Props) {
  const action = useAction("The builder was not started");
  return (
    <div class="plan-wait-item">
      <p>
        <strong>
          {count(ready, "step")} {ready === 1 ? "is" : "are"} ready to build.
        </strong>
      </p>
      <span class="button-row">
        {held ? (
          <span class="meta">{heldWords(held)}</span>
        ) : !building.live ? (
          <span class="meta">{NOT_LIVE}</span>
        ) : building.folder === null ? (
          <NoFolder project={project} />
        ) : (
          <StartAll
            pending={action.pending}
            onStart={() =>
              void action.run(async () => {
                await startBuilding(project, null);
                onChanged();
              })
            }
          />
        )}
      </span>
      <Failure of={action} />
    </div>
  );
}
