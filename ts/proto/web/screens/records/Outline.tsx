import type { Area, Summary } from "../../api/records.ts";
import type { GroupBy } from "../../parts/GroupSwitch.tsx";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { EntryRow } from "./EntryRow.tsx";
import { awaiting } from "./periods.ts";
import type { Placings } from "./placing.ts";

interface Props {
  readonly project: string;
  readonly areas: readonly Area[];
  readonly openId: string | null;
  // What the project's chat knows about the entries, and what the outline is grouped by.
  readonly placings: Placings;
  readonly by: GroupBy;
}
interface Group {
  readonly name: string;
  readonly title: string;
  readonly intro: string;
  readonly rows: readonly { readonly entry: Summary; readonly depth: number }[];
}
// A specification with more entries than this opens with its groups folded.
const FOLD_ABOVE = 40;

// The areas as groups, or the roadmap's parts with what belongs to each and, last, what belongs
// to none. An entry of two parts stands under both.
function groupsOf(areas: readonly Area[], { parts, of }: Placings, by: GroupBy): readonly Group[] {
  if (by === "area")
    return areas.map(({ name, title, intro, placed }) => ({ name, title, intro, rows: placed }));
  const entries = areas.flatMap((area) => area.placed.map(({ entry }) => ({ entry, depth: 0 })));
  const inPart = (part: string) =>
    entries.filter(({ entry }) => of.get(entry.id)?.parts.includes(part));
  return [
    ...parts.map((part) => ({
      name: `part/${part.id}`,
      title: part.name,
      intro: part.text,
      rows: inPart(part.id),
    })),
    {
      name: "part/none",
      title: "No part",
      intro: "These entries are not in the roadmap yet.",
      rows: entries.filter(({ entry }) => (of.get(entry.id)?.parts.length ?? 0) === 0),
    },
  ].filter((group) => group.rows.length > 0);
}

// The specification as a page to read: each group with its entries, an entry with its statement
// and indented under the one it rests on. A group's heading says how many entries it has and how
// many of them await the person; the group of the open record is unfolded.
export function Outline({ project, areas, openId, placings, by }: Props) {
  const view = useGroups(`specification/${project}`);
  if (areas.length === 0)
    return (
      <p class="empty">No specification entries yet. They appear when a decision creates one.</p>
    );
  const names = new Map(placings.parts.map((part) => [part.id, part.name]));
  const groups = groupsOf(areas, placings, by);
  const long = groups.reduce((sum, group) => sum + group.rows.length, 0) > FOLD_ABOVE;
  return (
    <>
      {groups.map((group) => {
        const foldedAtFirst = long && !group.rows.some(({ entry }) => entry.id === openId);
        const waits = awaiting(group.rows.map(({ entry }) => entry)).length;
        return (
          <ListGroup
            key={group.name}
            title={group.title}
            facts={`${group.rows.length}${waits > 0 ? ` · ${waits} waiting for you` : ""}`}
            folded={view.folded(group.name, foldedAtFirst)}
            onFold={() => view.toggleFold(group.name, foldedAtFirst)}
          >
            <p class="meta">{group.intro}</p>
            <ol class="rows">
              {group.rows.map(({ entry, depth }) => {
                const placing = placings.of.get(entry.id);
                return (
                  <EntryRow
                    key={entry.id}
                    project={project}
                    entry={entry}
                    active={entry.id === openId}
                    depth={depth}
                    placing={placing}
                    parts={
                      by === "part"
                        ? []
                        : (placing?.parts ?? []).flatMap((part) => names.get(part) ?? [])
                    }
                  />
                );
              })}
            </ol>
          </ListGroup>
        );
      })}
    </>
  );
}
