import type { Plan } from "../../../shared/plans.ts";
import { ShapeFiles } from "../run/ShapeFiles.tsx";
import { PlanSection } from "./PlanSection.tsx";
import { gateWords } from "./words.ts";

// The files the builders will write or change, with what is in each and the row that writes it.
export function ShapeSection({ plan }: { readonly plan: Plan }) {
  const subparts = plan.steps.length > 0 && plan.steps.every((step) => step.sub);
  return (
    <PlanSection id="plan-shape" stands={gateWords(plan.shape)}>
      {subparts ? (
        <p class="meta">A plan of subparts alone has no shape of the code of its own.</p>
      ) : plan.shape.files.length === 0 ? (
        <p class="meta">The session writes the shape of the code once the rows are accepted.</p>
      ) : (
        <ShapeFiles plan={plan} />
      )}
    </PlanSection>
  );
}
