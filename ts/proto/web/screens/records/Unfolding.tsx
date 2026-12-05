import type { LucideIcon } from "lucide-preact";
import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { Link } from "wouter-preact";
import { type Summary, showRecord } from "../../api/records.ts";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { TermText } from "../../parts/term/TermText.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { person } from "../../state/person.ts";
import { RecordLevels } from "./RecordLevels.tsx";

interface Props {
  readonly project: string;
  readonly record: Summary;
  readonly open: boolean;
  // Where closing the record leads: its group's page.
  readonly closed: string;
  readonly depth?: number;
  readonly mark: LucideIcon;
  // What the mark says, for a reader who does not see it.
  readonly markLabel: string;
  readonly tone: string;
  // The lines under the statement that say how the record stands.
  readonly children?: ComponentChildren;
  // What an open record shows first, above what its own page would.
  readonly first?: ComponentChildren;
  readonly onChanged: () => void;
}
const plain = (text: string) => text.replace(/[.\s]+$/u, "").toLowerCase();

// One record on its group's page, readable without opening it: its title, its statement, and how
// it stands. Opened, it shows under itself what its own page would.
export function Unfolding(props: Props) {
  const { project, record, open, closed, depth = 0, mark: Mark, markLabel, tone } = props;
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) item.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <li ref={item} data-open={open || undefined} style={{ "--depth": depth }}>
      <Link
        href={open ? closed : recordPath(project, record.id)}
        class={`row entry-row${open ? " active" : ""}${record.status === "current" ? "" : " faded"}`}
        data-tone={tone}
        aria-expanded={open}
      >
        <Mark size={15} aria-label={markLabel} />
        <span class="entry-text">
          <span class="row-line entry-title">{record.title}</span>
          {plain(record.statement) !== plain(record.title) && (
            <span class="entry-statement">
              <TermText text={record.statement} plain />
            </span>
          )}
          {props.children}
        </span>
      </Link>
      {open && (
        <Memory at={`record/${project}/${record.id}`}>
          <Opened {...props} />
        </Memory>
      )}
    </li>
  );
}

// What an open record shows under its statement.
function Opened({ project, record, first, onChanged }: Props) {
  const shown = useLoad(
    () => showRecord(project, record.id),
    [project, record.id],
    record.kind === "decision" ? "The decision did not load" : "The entry did not load",
  );
  if (shown.error) return <Failure of={shown} />;
  if (!shown.data || shown.data.level1.id !== record.id) return null;
  return (
    <div class="entry-detail">
      {first}
      {record.decidedBy !== person.value && (
        <CheckedText project={project} target={record.id} text={record.statement}>
          {(text) =>
            text === record.statement ? null : (
              <p class="statement">
                <TermText text={text} />
              </p>
            )
          }
        </CheckedText>
      )}
      <RecordLevels
        project={project}
        shown={shown.data}
        onChanged={() => {
          shown.reload();
          onChanged();
        }}
      />
    </div>
  );
}
