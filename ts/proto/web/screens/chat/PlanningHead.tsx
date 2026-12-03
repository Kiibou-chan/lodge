import { FileText } from "lucide-preact";
import { Link } from "wouter-preact";
import { planOn } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { planPagePath } from "../../parts/taskPaths.ts";
import { PlanBoard } from "../plan/PlanBoard.tsx";
import { PlanMore } from "../plan/PlanMore.tsx";
import { QuestionList } from "../questions/QuestionList.tsx";
import { HoldChips, NeedsLine } from "../run/Needs.tsx";
import { RunCard } from "../run/RunCard.tsx";
import type { ChatView } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  // The part or subpart that is planned here.
  readonly of: string;
  readonly onChanged: () => void;
}
// What stands above a planning chat: what its session started from, what the plan needs of
// others, how its tasks stand, and its rows once they have the go.
export function PlanningHead({ chat, of, onChanged }: Props) {
  const { planning, project } = chat;
  const plan = planOn(planning.plans, of);
  if (!plan)
    return (
      <p class="meta">
        Nothing is planned here yet. Planning starts once the plan above is accepted.
      </p>
    );
  const lines = plan.contract.lines.length;
  const rows = plan.steps.filter((step) => step.state !== "draft");
  const board = rows.length > 0 && plan.proposal === null;
  return (
    <div class="planning-head">
      <p class="meta">
        <FileText size={13} aria-hidden="true" /> This session started from the entries of “
        {plan.name}” and its contract of {count(lines, "line")}. It has not read the project's chat.{" "}
        <Link href={planPagePath(project, of)}>Open the plan</Link>
      </p>
      <NeedsLine planning={planning} needs={plan.needs} />
      <p class="planning-holds">
        <HoldChips planning={planning} of={of} />
      </p>
      <RunCard chat={chat} of={of} onChanged={onChanged} />
      <QuestionList project={project} planning={planning} of={of} onChanged={onChanged} />
      {board ? (
        <PlanBoard project={project} planning={planning} plan={plan} onChanged={onChanged} bare />
      ) : (
        <PlanMore project={project} plan={plan} building={null} onChanged={onChanged} turn={0} />
      )}
    </div>
  );
}
