import { ListChecks } from "lucide-preact";
import { planOn } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { StepList } from "../plan/PlanBoard.tsx";
import { GateLine } from "../run/GateLine.tsx";
import { PLAN_DECLINE } from "../run/words.ts";
import type { ChatView, Proposed } from "./view.ts";

interface Props {
  readonly chat: ChatView;
  readonly item: Proposed;
  readonly onChanged: () => void;
}
// The plan the session proposes for a part or subpart: its rows in order, each a step that is
// built directly or a subpart that gets a plan of its own, with what a check found, and the go.
export function PlanLine({ chat, item, onChanged }: Props) {
  const plan = planOn(chat.planning.plans, item.value);
  if (!plan) return null;
  return (
    <GateLine
      project={chat.project}
      item={item}
      icon={ListChecks}
      lead="The steps in the order they are built. A step is built directly, and a subpart gets a plan of its own."
      accept="Accept the plan"
      decline={PLAN_DECLINE}
      hint="Nothing is built until you accept the plan. To change it, write in the chat what should change."
      held={null}
      onChanged={onChanged}
    >
      <StepList chat={chat} plan={plan} />
      {plan.leaves.length > 0 && (
        <p class="meta">This plan leaves out {count(plan.leaves.length, "entry", "entries")}.</p>
      )}
    </GateLine>
  );
}
