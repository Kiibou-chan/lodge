import { Link } from "wouter-preact";
import { type Plan, planOn } from "../../../shared/plans.ts";
import { boardPath, buildingPath, chatPath, planPagePath } from "../../parts/taskPaths.ts";
import { labelOf } from "../../state/marks.ts";
import type { ChatView } from "../chat/view.ts";
import { roundWords } from "../run/roundWords.ts";
import { kindOf } from "../run/words.ts";
import { SECTIONS, type SectionId } from "./PlanSection.tsx";

// The plans above a plan, the part's own first.
function above(plans: readonly Plan[], plan: Plan): readonly Plan[] {
  const parent = plan.parent === null ? undefined : planOn(plans, plan.parent);
  return parent ? [...above(plans, parent), parent] : [];
}

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
  // The section that waits for the author, which stands first on the page.
  readonly yours: SectionId | null;
  // Whether the part is a stage of a rework.
  readonly stage: boolean;
}
// Where the plan stands in the project, and links to its sections in the order of the page.
export function PlanHead({ chat, plan, yours, stage }: Props) {
  const { project } = chat;
  const sections = [
    ...SECTIONS.filter((each) => each.id === yours),
    ...SECTIONS.filter((each) => each.id !== yours),
  ];
  return (
    <header class="plan-page-head">
      <nav class="crumbs" aria-label="Where this plan is">
        <Link href={chatPath(project)}>{labelOf(project)}</Link>
        {" › "}
        <Link href={boardPath(project)}>Roadmap</Link>
        {above(chat.planning.plans, plan).map((each) => (
          <span key={each.of}>
            {" › "}
            <Link href={planPagePath(project, each.of)}>{each.name}</Link>
          </span>
        ))}
      </nav>
      <div class="plan-page-title">
        <h1>Plan of “{plan.name}”</h1>
        <span class="tag">
          {kindOf(plan) !== "part" ? "Subpart" : stage ? "Stage of a rework" : "Part"}
        </span>
        {plan.round > 1 && <span class="tag">{roundWords(plan.round)}</span>}
      </div>
      {plan.text !== "" && <p>{plan.text}</p>}
      {plan.state !== "planning" && plan.state !== "proposed" && (
        <p class="meta">
          This plan is approved. <Link href={buildingPath(project, plan.of)}>Open the build</Link>.
        </p>
      )}
      <nav class="plan-page-sections" aria-label="Sections of the plan">
        {sections.map((section) => (
          <a
            key={section.id}
            href={`#${section.id}`}
            data-yours={section.id === yours ? "" : undefined}
          >
            {section.title}
            {section.id === yours && " · waits for you"}
          </a>
        ))}
      </nav>
    </header>
  );
}
