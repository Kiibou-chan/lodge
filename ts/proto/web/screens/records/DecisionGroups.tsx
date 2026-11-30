import type { Summary } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { grouped } from "./periods.ts";
import { RecordRow } from "./RecordRow.tsx";

interface Props {
  readonly project: string;
  readonly records: readonly Summary[];
  readonly openId: string | null;
  // How many further decisions the list leaves out.
  readonly more: number;
}
// A project's decisions in groups: what awaits the person, what is in effect by age, and what no
// longer is.
export function DecisionGroups({ project, records, openId, more }: Props) {
  const view = useGroups(`decisions/${project}`);
  if (records.length === 0)
    return <p class="empty">No decisions yet. They appear as the project's work settles them.</p>;
  return (
    <>
      {grouped(records).map((group) => {
        const rows = view.shortened(group.id, group.records, (record) => record.id === openId);
        return (
          <ListGroup
            key={group.id}
            title={group.title}
            facts={group.records.length}
            folded={view.folded(group.id, group.foldedAtFirst)}
            onFold={() => view.toggleFold(group.id, group.foldedAtFirst)}
            rest={view.rest(group.records, rows)}
            onLength={() => view.toggleLength(group.id)}
          >
            <ol class="rows">
              {rows.map((record) => (
                <RecordRow
                  key={record.id}
                  project={project}
                  record={record}
                  active={record.id === openId}
                />
              ))}
            </ol>
          </ListGroup>
        );
      })}
      {more > 0 && (
        <p class="empty">{count(more, "older decision")} not listed. Search to find them.</p>
      )}
    </>
  );
}
