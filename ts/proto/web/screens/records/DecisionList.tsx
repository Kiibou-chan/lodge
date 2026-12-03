import { Link } from "wouter-preact";
import { count } from "../../parts/count.ts";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { type DecisionGroup, decisionsIn } from "./decisionGroups.ts";

interface Props {
  readonly project: string;
  readonly groups: readonly DecisionGroup[];
  // The group whose page is open.
  readonly open: string | null;
}
// A project's decisions as their groups, each opening the page that shows its decisions together.
// Groups of one kind stand under a heading that says how many decisions they hold.
export function DecisionList({ project, groups, open }: Props) {
  if (groups.length === 0)
    return (
      <p class="empty">
        No decisions yet. They appear here when you or an agent decides something.
      </p>
    );
  // The groups that follow one another under one heading.
  const runs: DecisionGroup[][] = [];
  for (const group of groups) {
    const run = runs.at(-1);
    if (run && run[0]?.section === group.section) run.push(group);
    else runs.push([group]);
  }
  return (
    <>
      {runs.map((own) => {
        const section = own[0]?.section ?? null;
        return (
          <section key={own[0]?.key} class="group-list">
            {section !== null && (
              <h2 class="label">
                {section} · {count(decisionsIn(own), "decision")}
              </h2>
            )}
            <ol class="rows">
              {own.map((group) => (
                <li key={group.key}>
                  <Link
                    href={recordPath(project, group.key)}
                    class={`row group-row${group.key === open ? " active" : ""}`}
                    aria-current={group.key === open ? "true" : undefined}
                  >
                    <span class="row-line">
                      {group.task ? <Ref project={project} id={group.task} plain /> : group.title}
                    </span>
                    <span class="row-meta">{group.rows.length}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </>
  );
}
