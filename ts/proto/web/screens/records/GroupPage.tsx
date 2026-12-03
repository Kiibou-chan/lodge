import { ChevronLeft } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import { recordPath } from "../../parts/RecordLink.tsx";

interface Props {
  readonly project: string;
  readonly title: ComponentChildren;
  readonly intro: string;
  readonly facts: string;
  // What the group holds: its rows, under headings where it has them.
  readonly children: ComponentChildren;
}
// A group of records as a page to read: what the group is, and its records one under the other.
export function GroupPage({ project, title, intro, facts, children }: Props) {
  return (
    <article class="detail group-page">
      <Link href={recordPath(project)} class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Records
      </Link>
      <h2 class="question">{title}</h2>
      <p class="meta">{intro}</p>
      <p class="meta">{facts}</p>
      {children}
    </article>
  );
}
