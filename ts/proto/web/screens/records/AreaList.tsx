import { Link } from "wouter-preact";
import { recordPath } from "../../parts/RecordLink.tsx";
import { factsOf, type Group } from "./groups.ts";

interface Props {
  readonly project: string;
  readonly groups: readonly Group[];
  // The group whose page is open.
  readonly open: string | null;
}
// The specification as its areas, or as the parts of the roadmap: each opens the page that shows
// its entries together.
export function AreaList({ project, groups, open }: Props) {
  if (groups.length === 0)
    return (
      <p class="empty">No specification entries yet. They appear when a decision creates one.</p>
    );
  return (
    <ol class="rows">
      {groups.map((group) => (
        <li key={group.key}>
          <Link
            href={recordPath(project, group.key)}
            class={`row${group.key === open ? " active" : ""}`}
            aria-current={group.key === open ? "true" : undefined}
          >
            <span class="row-line entry-title">{group.title}</span>
            <span class="entry-statement">{group.intro}</span>
            <span class="row-meta">{factsOf(group)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
