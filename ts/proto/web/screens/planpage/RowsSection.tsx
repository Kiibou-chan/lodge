import { lineMark } from "../../../shared/lines.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { PlanSection } from "./PlanSection.tsx";
import { StepLanes, type StepsProps } from "./StepLanes.tsx";
import { rowsWords } from "./words.ts";

// The plan's steps as full cards in rows, joined by what they need.
export function RowsSection(props: StepsProps) {
  const { plan } = props;
  return (
    <PlanSection
      id="plan-rows"
      stands={rowsWords(plan)}
      empty={plan.steps.length === 0 && plan.leaves.length === 0}
    >
      {plan.steps.length === 0 ? (
        <p class="meta">The session names the steps once the contract is accepted.</p>
      ) : (
        <>
          {props.trail && (
            <p class="line-picked">
              <span>
                Following contract line {lineMark(props.trail.line)}: the steps that work on it
                stand out.
              </span>
              <Button variant="quiet" onClick={() => props.onPick(null)}>
                Show every step alike
              </Button>
            </p>
          )}
          <StepLanes {...props} />
        </>
      )}
      {plan.leaves.length > 0 && (
        <p class="meta">
          This plan builds nothing of {count(plan.leaves.length, "entry", "entries")} of its part.
        </p>
      )}
    </PlanSection>
  );
}
