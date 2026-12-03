import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { shapePagePath } from "../../parts/taskPaths.ts";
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
  // A line of the contract picked on the page, counted from 1, whose paths the views light.
  readonly line?: number | null;
}
// The shape of the code the builders will write, or the subparts of a plan of subparts: the views
// that draw it, and the list by file. The shape is shown here only, not again in the chat beside.
export function ShapeSection({ chat, plan, found, line = null }: Props) {
  const subparts = plan.steps.some((step) => step.sub);
  const only = plan.steps.length > 0 && plan.steps.every((step) => step.sub);
  const files = plan.shape.files.length > 0;
  return (
    <PlanSection id="plan-shape" stands={only ? null : gateWords(plan.shape)}>
      {files || subparts ? (
        <>
          {files && <ShapeFound found={found} />}
          <ShapeView plan={plan} chat={chat} line={line} />
          {files && (
            <p class="meta">
              <Link href={shapePagePath(chat.project, plan.of)}>
                Open the shape of the code on its own page
              </Link>
            </p>
          )}
        </>
      ) : (
        <p class="meta">The session writes the shape of the code once the rows are accepted.</p>
      )}
    </PlanSection>
  );
}
