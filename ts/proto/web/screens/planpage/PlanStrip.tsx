import type { Plan, Planning } from "../../../shared/plans.ts";
import { type Stage, stagesOf } from "./stages.ts";

const MARKS: Readonly<Record<Stage["state"], string>> = {
  done: "Done",
  now: "Being worked on",
  waits: "Waits for you",
  held: "Held by another part",
  todo: "Not reached",
};
const LEGEND = ["done", "now", "waits", "held"] as const;

interface Props {
  readonly planning: Planning;
  readonly plan: Plan;
  // Whether a session works in the plan's chat now.
  readonly working: boolean;
}
// Where the plan stands, as one strip from its first stage to all of it built: a mark for each
// stage, filled where it is there, with who gave its go or what it waits for.
export function PlanStrip({ planning, plan, working }: Props) {
  return (
    <section class="plan-strip" aria-label="Where the plan stands">
      <ol>
        {stagesOf(planning, plan, working).map((stage) => (
          <li key={stage.name} data-state={stage.state}>
            <span class="plan-strip-mark" role="img" aria-label={MARKS[stage.state]} />
            <span class="plan-strip-name">{stage.name}</span>
            {stage.line !== "" && <span class="plan-strip-line">{stage.line}</span>}
          </li>
        ))}
      </ol>
      <p class="plan-legend">
        {LEGEND.map((state) => (
          <span key={state} data-state={state}>
            {MARKS[state]}
          </span>
        ))}
      </p>
    </section>
  );
}
