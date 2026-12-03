import { ListChecks } from "lucide-preact";
import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { answerProposal } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { StepList } from "../plan/PlanBoard.tsx";
import type { Proposed } from "./view.ts";

const OUTCOME = {
  asks: "Waiting for your answer",
  done: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn by the session",
} as const;

interface Props {
  readonly project: string;
  readonly item: Proposed;
  readonly plans: readonly Plan[];
  readonly onChanged: () => void;
}
// The plan the session proposes for a part: its steps in order, with what each comes after and
// what a check found, and her go. Once answered it is a quiet line that says how it ended.
export function PlanLine({ project, item, plans, onChanged }: Props) {
  const action = useAction("The proposal was not answered");
  const plan = plans.find((each) => each.part === item.value);
  const answer = (accept: boolean) =>
    action.run(async () => {
      await answerProposal(project, item.id, accept);
      onChanged();
    });
  if (item.state !== "asks" || !plan)
    return (
      <p class="action-line" id={item.id}>
        <ListChecks size={14} aria-hidden="true" />
        <span>
          {item.title} <span class="meta">· {OUTCOME[item.state]}</span>
        </span>
        {item.state === "done" && (
          <Link class="btn btn-primary" href={boardPath(project)}>
            Open the roadmap
          </Link>
        )}
      </p>
    );
  const proposed = plan.steps.filter((step) => step.state === "draft");
  return (
    <div class="action-line plan-line" id={item.id} data-tone="start">
      <ListChecks size={14} aria-hidden="true" />
      <div class="action-text">
        <strong>{item.title}</strong>
        <p>{item.text}</p>
        <StepList project={project} plans={plans} plan={plan} />
        {plan.leaves.length > 0 && (
          <p class="meta">
            This plan builds nothing of {count(plan.leaves.length, "entry", "entries")} of the part.
          </p>
        )}
        <p class="meta">
          Accepting makes {proposed.length === 1 ? "the step a task" : "each step a task"}. Nothing
          is built before you start the building on the roadmap. To change the plan, write what
          should change.
        </p>
        {item.running && <p class="meta">Answer after the session’s turn has finished.</p>}
      </div>
      {!item.running && (
        <span class="button-row">
          <Button variant="primary" disabled={action.pending} onClick={() => void answer(true)}>
            Accept the plan
          </Button>
          <Button disabled={action.pending} onClick={() => void answer(false)}>
            Not now
          </Button>
        </span>
      )}
      <Failure of={action} />
    </div>
  );
}
