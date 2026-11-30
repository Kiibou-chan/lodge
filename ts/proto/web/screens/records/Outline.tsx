import type { Area } from "../../api/records.ts";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { awaiting } from "./periods.ts";
import { RecordRow } from "./RecordRow.tsx";

interface Props {
  readonly project: string;
  readonly areas: readonly Area[];
  readonly openId: string | null;
}
// A specification with more entries than this opens with its areas folded.
const FOLD_ABOVE = 40;

// The specification: each area with its entries, an entry indented under the one it rests on. An
// area's heading says how many entries it has and how many of them await the person; the area of
// the open record is unfolded.
export function Outline({ project, areas, openId }: Props) {
  const view = useGroups(`specification/${project}`);
  if (areas.length === 0)
    return (
      <p class="empty">No specification entries yet. They appear when a decision creates one.</p>
    );
  const long = areas.reduce((sum, area) => sum + area.placed.length, 0) > FOLD_ABOVE;
  return (
    <>
      {areas.map((area) => {
        const foldedAtFirst = long && !area.placed.some(({ entry }) => entry.id === openId);
        const waits = awaiting(area.placed.map(({ entry }) => entry)).length;
        return (
          <ListGroup
            key={area.name}
            title={area.title}
            facts={`${area.placed.length}${waits > 0 ? ` · ${waits} waiting for you` : ""}`}
            folded={view.folded(area.name, foldedAtFirst)}
            onFold={() => view.toggleFold(area.name, foldedAtFirst)}
          >
            <p class="meta">{area.intro}</p>
            <ol class="rows">
              {area.placed.map(({ entry, depth }) => (
                <RecordRow
                  key={entry.id}
                  project={project}
                  record={entry}
                  active={entry.id === openId}
                  depth={depth}
                  brief
                />
              ))}
            </ol>
          </ListGroup>
        );
      })}
    </>
  );
}
