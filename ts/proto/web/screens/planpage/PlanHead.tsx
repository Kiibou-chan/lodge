import { Link } from "wouter-preact";
import { type Plan, planOn } from "../../../shared/plans.ts";
import { boardPath, chatPath, planningPath, planPagePath } from "../../parts/taskPaths.ts";
import { labelOf } from "../../state/marks.ts";
import type { ChatView } from "../chat/view.ts";
import { kindOf } from "../run/words.ts";
import { agentName } from "../sessions/states.ts";
import { MoreMenu } from "./MoreMenu.tsx";
import { SECTIONS } from "./PlanSection.tsx";

// The plans above a plan, the part's own first.
function above(plans: readonly Plan[], plan: Plan): readonly Plan[] {
  const parent = plan.parent === null ? undefined : planOn(plans, plan.parent);
  return parent ? [...above(plans, parent), parent] : [];
}

interface Props {
  readonly chat: ChatView;
  readonly plan: Plan;
}
// Where the plan stands in the project, who plans it, and a line of links to its sections.
export function PlanHead({ chat, plan }: Props) {
  const { project } = chat;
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
        <span class="tag">{kindOf(plan) === "part" ? "Part" : "Subpart"}</span>
        <MoreMenu />
      </div>
      {plan.text !== "" && <p>{plan.text}</p>}
      <p class="meta">
        Planned by {agentName(chat.agent)} in a chat of its own.{" "}
        <Link href={planningPath(project, plan.of)}>Open the planning chat</Link>
      </p>
      <nav class="plan-page-sections" aria-label="Sections of the plan">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`}>
            {section.title}
          </a>
        ))}
      </nav>
    </header>
  );
}
