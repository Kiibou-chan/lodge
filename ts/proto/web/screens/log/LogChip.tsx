import { CircleHelp, ListTodo, ListTree } from "lucide-preact";
import { Link } from "wouter-preact";
import type { LogRef } from "../../api/log.ts";
import { Ref } from "../../parts/Ref.tsx";
import { boardPath } from "../../parts/taskPaths.ts";

interface Props {
  readonly project: string;
  readonly of: LogRef;
}
// The thing a line of the log names, as a chip with the icon of its kind; a record, a plan, and a
// part lead to their page.
export function LogChip({ project, of }: Props) {
  if (of.kind === "record" || of.kind === "plan")
    return <Ref project={project} id={of.id} title={of.title} />;
  if (of.kind === "part")
    return (
      <Link href={boardPath(project)} class="ref titled">
        <ListTree size={12} aria-hidden="true" />
        <span class="ref-text">{of.title}</span>
      </Link>
    );
  const Icon = of.kind === "todo" ? ListTodo : CircleHelp;
  return (
    <span class="ref titled">
      <Icon size={12} aria-hidden="true" />
      <span class="ref-text">{of.title}</span>
    </span>
  );
}
