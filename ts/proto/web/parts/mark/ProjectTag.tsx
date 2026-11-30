import { labelOf } from "../../state/marks.ts";
import { useScope } from "../../state/scope.ts";
import { ProjectMark } from "./ProjectMark.tsx";

// Says which project a row or an item belongs to, while all projects show; inside one project
// every row is that project's, and nothing is said.
export function ProjectTag({ project }: { readonly project: string }) {
  if (useScope() !== null) return null;
  return (
    <span class="project-tag">
      <ProjectMark project={project} small />
      <span class="project">{labelOf(project)}</span>
    </span>
  );
}
