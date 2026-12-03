import type { Decided } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { DecisionEntry } from "./DecisionEntry.tsx";
import type { DecisionGroup } from "./decisionGroups.ts";
import { GroupPage } from "./GroupPage.tsx";

interface Props {
  readonly project: string;
  readonly group: DecisionGroup;
  readonly all: readonly Decided[];
  readonly me: string | null;
  // The decision that is unfolded.
  readonly openId: string | null;
  readonly entries: ReadonlyMap<string, string>;
  readonly onChanged: () => void;
}
// One group of decisions as a page to read: each with what was decided and how far it stands. A
// decision unfolds in place.
export function DecisionPage({ project, group, all, me, openId, entries, onChanged }: Props) {
  return (
    <GroupPage
      project={project}
      title={group.task ? <Ref project={project} id={group.task} plain /> : group.title}
      intro={group.intro}
      facts={count(group.rows.length, "decision")}
    >
      <ol class="rows">
        {group.rows.map((decision) => (
          <DecisionEntry
            key={decision.id}
            project={project}
            decision={decision}
            all={all}
            me={me}
            open={decision.id === openId}
            closed={recordPath(project, group.key)}
            entries={entries}
            onChanged={onChanged}
          />
        ))}
      </ol>
    </GroupPage>
  );
}
