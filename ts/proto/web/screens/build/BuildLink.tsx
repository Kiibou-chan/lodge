import { Link } from "wouter-preact";
import type { Step } from "../../../shared/plans.ts";
import { buildPath } from "./words.ts";

// A link from a step to the page of its last build, where it has one.
export function BuildLink({ project, step }: { readonly project: string; readonly step: Step }) {
  const last = step.runs.findLast((run) => run.kind === "started");
  if (last?.kind !== "started") return null;
  return (
    <Link class="build-link" href={buildPath(project, step.id, last.id)}>
      {step.state === "building" ? "Follow the builder" : "How the build went"}
    </Link>
  );
}
