import { Link } from "wouter-preact";
import { type Plan, planOn } from "../../../shared/plans.ts";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath, planPagePath } from "../../parts/taskPaths.ts";

type Failed = Parameters<typeof Failure>[0]["of"];

// Where a plan is not started: what starts it, for a part and for a subpart.
export function NoPlan({
  project,
  of,
  plans,
}: {
  readonly project: string;
  readonly of: string;
  readonly plans: readonly Plan[];
}) {
  const above = plans.find((plan) => plan.steps.some((step) => step.id === of));
  const parent = above && planOn(plans, above.of);
  return (
    <section class="screen">
      {parent ? (
        <p class="empty">
          This subpart has no plan yet. It starts once the plan above it has its go.{" "}
          <Link href={planPagePath(project, parent.of)}>Open the plan of “{parent.name}”</Link>
        </p>
      ) : (
        <p class="empty">
          This plan is not started. A part's plan starts from the roadmap.{" "}
          <Link href={boardPath(project)}>Open the roadmap</Link>
        </p>
      )}
    </section>
  );
}

// A page that did not load: what failed, then what to do.
export function LoadFailed({ of }: { readonly of: Failed }) {
  return (
    <>
      <Failure of={of} page />
      <p class="meta">Reload the page to try again.</p>
    </>
  );
}

// Where the plan has no shape of the code yet, inside the page of the shape.
export function NoShape({ project, of }: { readonly project: string; readonly of: string }) {
  return (
    <p class="empty">
      This plan has no shape of the code yet. The session writes it once the plan's steps are
      accepted. <Link href={planPagePath(project, of)}>Open the plan</Link>
    </p>
  );
}
