import type { Plan } from "../../../shared/plans.ts";
import type { ChatView } from "../chat/view.ts";
import { ShapeView } from "../shape/ShapeView.tsx";
import { ShapeFound } from "./CheckBox.tsx";
import type { Found } from "./checkFound.ts";
import { PlanSection } from "./PlanSection.tsx";
import { gateWords } from "./words.ts";

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  readonly found: readonly Found[];
}
// The shape of the code the builders will write: the list by file, the map, the data, and the paths.
export function ShapeSection({ chat, plan, found }: Props) {
  const subparts = plan.steps.length > 0 && plan.steps.every((step) => step.sub);
  return (
    <PlanSection id="plan-shape" stands={gateWords(plan.shape)}>
      {subparts ? (
        <p class="meta">A plan of subparts alone has no shape of the code of its own.</p>
      ) : plan.shape.files.length === 0 ? (
        <p class="meta">The session writes the shape of the code once the rows are accepted.</p>
      ) : (
        <>
          <ShapeFound found={found} />
          <ShapeView plan={plan} chat={chat} />
        </>
      )}
    </PlanSection>
  );
}
