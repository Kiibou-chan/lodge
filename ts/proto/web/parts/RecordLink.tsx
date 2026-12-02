import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import { projectPath } from "../state/scope.ts";

export const recordPath = (project: string, id?: string) =>
  projectPath("records", project, id ? `/${id}` : "");

interface Props {
  readonly project: string;
  readonly id: string;
  readonly children: ComponentChildren;
}
// A link to a record under its title; a bare ID is drawn by `Ref`.
export function RecordLink({ project, id, children }: Props) {
  return (
    <Link href={recordPath(project, id)} class="record-link">
      {children}
    </Link>
  );
}
