import { Link } from "wouter-preact";
import { type Plan, planOn } from "../../../shared/plans.ts";
import { boardPath, chatPath, planPagePath } from "../../parts/taskPaths.ts";
import { labelOf } from "../../state/marks.ts";

// A plan and the plans above it, the part's own first.
function plansTo(plans: readonly Plan[], plan: Plan): readonly Plan[] {
  const parent = plan.parent === null ? undefined : planOn(plans, plan.parent);
  return [...(parent ? plansTo(plans, parent) : []), plan];
}

interface Props {
  readonly project: string;
  readonly plans: readonly Plan[];
  readonly plan: Plan;
  // The level below the plan this page shows.
  readonly here: string;
}
// Where a page stands among the levels of one map: the roadmap, the part, each subpart, and the
// level of this page; each level above is a link that steps out to it.
export function LevelTrail({ project, plans, plan, here }: Props) {
  return (
    <nav class="crumbs" aria-label="Where this is">
      <Link href={chatPath(project)}>{labelOf(project)}</Link>
      {" › "}
      <Link href={boardPath(project)}>Roadmap</Link>
      {plansTo(plans, plan).map((each) => (
        <span key={each.of}>
          {" › "}
          <Link href={planPagePath(project, each.of)}>{each.name}</Link>
        </span>
      ))}
      {" › "}
      <span aria-current="page">{here}</span>
    </nav>
  );
}
