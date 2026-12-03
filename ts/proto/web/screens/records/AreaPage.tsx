import { recordPath } from "../../parts/RecordLink.tsx";
import { AreaEntry } from "./AreaEntry.tsx";
import { GroupPage } from "./GroupPage.tsx";
import { factsOf, type Group } from "./groups.ts";
import type { Placings } from "./placing.ts";

interface Props {
  readonly project: string;
  readonly group: Group;
  // The entry that is unfolded.
  readonly openId: string | null;
  readonly placings: Placings;
  // Whether each entry names the parts it belongs to, which a part's own page leaves out.
  readonly withParts: boolean;
  readonly onChanged: () => void;
}
// One area of the specification as a page to read: its entries together, each with its whole
// statement and indented under the one it rests on. An entry unfolds in place.
export function AreaPage({ project, group, openId, placings, withParts, onChanged }: Props) {
  const names = new Map(placings.parts.map((part) => [part.id, part.name]));
  return (
    <GroupPage project={project} title={group.title} intro={group.intro} facts={factsOf(group)}>
      {group.rows.map(({ entry, depth }) => {
        const placing = placings.of.get(entry.id);
        return (
          <AreaEntry
            key={entry.id}
            project={project}
            entry={entry}
            open={entry.id === openId}
            closed={recordPath(project, group.key)}
            depth={depth}
            placing={placing}
            parts={withParts ? (placing?.parts ?? []).flatMap((part) => names.get(part) ?? []) : []}
            onChanged={onChanged}
          />
        );
      })}
    </GroupPage>
  );
}
