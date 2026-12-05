import { ChevronLeft } from "lucide-preact";
import { Link } from "wouter-preact";
import { showRecord } from "../../api/records.ts";
import { Age } from "../../parts/Age.tsx";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { TermText } from "../../parts/term/TermText.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { person } from "../../state/person.ts";
import { RecordLevels } from "./RecordLevels.tsx";
import { StatusMark } from "./StatusMark.tsx";

interface Props {
  readonly project: string;
  readonly id: string;
  // Called after a write that changes what the lists beside the page show.
  readonly onChanged: () => void;
}
// One record in its three levels: what holds, why (one step away), and where it comes from.
export function RecordPage({ project, id, onChanged }: Props) {
  const shown = useLoad(() => showRecord(project, id), [project, id], "The record did not load");
  const changed = () => {
    shown.reload();
    onChanged();
  };
  if (shown.error) return <Failure of={shown} />;
  if (!shown.data || shown.data.level1.id !== id) return null;
  const record = shown.data.level1;
  return (
    <article class="detail record">
      <Link href={recordPath(project)} class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Records
      </Link>
      <header class="detail-head">
        <StatusMark record={record} />
        <Ref project={project} id={record.id} own />
        <span class="meta">
          {record.area ?? record.scope} · {record.decidedBy}
        </span>
        <Age at={record.date} />
      </header>
      <h2 class="question">{record.title}</h2>
      {record.decidedBy === person.value ? (
        <p class="statement">
          <TermText text={record.statement} />
        </p>
      ) : (
        <CheckedText project={project} target={id} text={record.statement}>
          {(text) => (
            <p class="statement">
              <TermText text={text} />
            </p>
          )}
        </CheckedText>
      )}
      <RecordLevels project={project} shown={shown.data} onChanged={changed} />
    </article>
  );
}
