import { CircleCheck, CircleDashed, CircleHelp, Scale } from "lucide-preact";
import type { Decided } from "../../api/records.ts";
import { Age } from "../../parts/Age.tsx";
import { count } from "../../parts/count.ts";
import { Linked, Ref } from "../../parts/Ref.tsx";
import { standingOf } from "./decisionGroups.ts";
import { Unfolding } from "./Unfolding.tsx";

const MARKS = { go: CircleCheck, held: CircleHelp, question: CircleDashed } as const;
const TIMES = ["", "once", "twice"];

interface Props {
  readonly project: string;
  readonly decision: Decided;
  // Every decision of the project, to name who confirmed this one.
  readonly all: readonly Decided[];
  readonly me: string | null;
  readonly open: boolean;
  // Where closing the decision leads: its group's page.
  readonly closed: string;
  // The titles of the project's specification entries.
  readonly entries: ReadonlyMap<string, string>;
  readonly onChanged: () => void;
}
// One decision on its group's page: what was decided, how far it stands, who decided it, and what
// it did to the specification. Opened, it names the entries it made or changed first.
export function DecisionEntry({ decision, all, me, entries, ...rest }: Props) {
  const standing = standingOf(decision, all, me);
  const made = decision.entries;
  return (
    <Unfolding
      {...rest}
      record={decision}
      mark={standing ? MARKS[standing.tone] : Scale}
      markLabel={standing?.text ?? "Decision"}
      tone={standing?.tone ?? "question"}
      first={
        made.length > 0 && (
          <p class="made">
            <span class="label">Entries made or changed</span>
            {made.map((entry) => (
              <Ref key={entry} project={rest.project} id={entry} title={entries.get(entry)} />
            ))}
          </p>
        )
      }
    >
      <span class="row-meta">
        {standing && (
          <span class="standing" data-tone={standing.tone}>
            <Linked project={rest.project} text={standing.text} plain />
          </span>
        )}
        {decision.decidedBy !== me && <span>{decision.decidedBy}</span>}
        {decision.rewrites > 0 && (
          <span>Rewritten {TIMES[decision.rewrites] ?? `${decision.rewrites} times`}</span>
        )}
        {made.length > 0 && <span>{count(made.length, "entry", "entries")}</span>}
        <Age at={decision.date} />
      </span>
    </Unfolding>
  );
}
