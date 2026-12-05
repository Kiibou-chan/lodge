import { Link } from "wouter-preact";
import type { Listed } from "../../../shared/planCalls.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { buildingPath, stepPagePath } from "../../parts/taskPaths.ts";
import { stagesOf } from "./stages.ts";

// What each mark of the strip means, for its legend. A stage's own line says how it stands.
const MARKS = {
  done: "Done",
  now: "Being worked on",
  waits: "Waits for you",
  held: "Held by another part",
} as const;
const LEGEND = ["done", "now", "waits", "held"] as const;

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  // Whether a session works in the plan's chat now.
  readonly working: boolean;
  // The chat's calls, which say whether she confirmed a go of the session.
  readonly events?: readonly Listed[];
}
// Where the plan stands, as one strip from its first stage to all of it built: a mark for each
// stage, filled where it is there, with who gave its go or what it waits for.
export function PlanStrip({ project, planning, plan, working, events }: Props) {
  const stages = stagesOf(planning, plan, working, events);
  // The legend names the marks the strip shows, and no others.
  const legend = LEGEND.filter((state) => stages.some((stage) => stage.state === state));
  return (
    <section class="plan-strip" aria-label="Where the plan stands">
      <ol>
        {stages.map((stage) => (
          <li key={stage.name} data-state={stage.state}>
            <span class="plan-strip-mark" aria-hidden="true" />
            <span class="plan-strip-name">
              {stage.step ? (
                <Link href={stepPagePath(project, plan.of, stage.step)}>{stage.name}</Link>
              ) : (
                stage.name
              )}
            </span>
            <span class="plan-strip-line">
              {stage.line}
              {stage.build && plan.state !== "planning" && plan.state !== "proposed" && (
                <Link class="plan-strip-link" href={buildingPath(project, plan.of)}>
                  Open the build
                </Link>
              )}
            </span>
          </li>
        ))}
      </ol>
      {legend.length > 1 && (
        <p class="plan-legend">
          {legend.map((state) => (
            <span key={state} data-state={state}>
              {MARKS[state]}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}
