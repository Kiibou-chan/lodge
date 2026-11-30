import { ChevronLeft } from "lucide-preact";
import { Link } from "wouter-preact";
import { confirmRecord, showRecord } from "../../api/records.ts";
import { Age } from "../../parts/Age.tsx";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { RecordLink, recordPath } from "../../parts/RecordLink.tsx";
import { Linked, Ref } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { TextForm } from "../../parts/TextForm.tsx";
import { Threads } from "../../parts/Threads.tsx";
import { useAction } from "../../parts/useAction.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { person } from "../../state/person.ts";
import { answered } from "../../state/waiting.ts";
import { openFlags } from "./flags.ts";
import { Provenance } from "./Provenance.tsx";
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
  const confirming = useAction("The record was not confirmed");
  const changed = () => {
    shown.reload();
    onChanged();
  };
  if (shown.error) return <Failure of={shown} />;
  if (!shown.data || shown.data.level1.id !== id) return null;
  const { level1: record, level2, level3, changing, threads, confirmable } = shown.data;
  const open = openFlags(record);
  const settled = record.flags.filter((flag) => !open.includes(flag));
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
        <p class="statement">{record.statement}</p>
      ) : (
        <CheckedText project={project} target={id} text={record.statement}>
          {(text) => <p class="statement">{text}</p>}
        </CheckedText>
      )}
      {open.length > 0 && (
        <ul class="flags">
          {open.map((flag) => (
            <li key={flag}>
              <Linked project={project} text={sentence(flag)} />
            </li>
          ))}
        </ul>
      )}
      {settled.length > 0 && (
        <p class="meta">
          <Linked project={project} text={sentence(settled.join(" · "))} />
        </p>
      )}
      {confirmable && (
        <Fold name="confirm" class="level" open={open.some((flag) => flag.startsWith("awaiting"))}>
          <summary>Confirm as yours</summary>
          <TextForm
            label="Your words"
            submit="Confirm"
            primary
            action={confirming}
            onSubmit={async (words) => {
              await answered(confirmRecord(project, id, words));
              changed();
            }}
          />
          <Failure of={confirming} />
        </Fold>
      )}
      {record.kind === "decision" && level2 && (
        <Fold name="reasoning" class="level">
          <summary>Reasoning</summary>
          <p class="reasoning">
            <Linked project={project} text={level2} />
          </p>
        </Fold>
      )}
      {record.kind === "spec" && changing.length > 0 && (
        <Fold name="behind" class="level">
          <summary>Decisions behind it</summary>
          <ul class="behind">
            {changing.map((decision) => (
              <li key={decision.id}>
                <RecordLink project={project} id={decision.id}>
                  {decision.title}
                </RecordLink>
                <span class="meta">
                  {" "}
                  {sentence(decision.status)} · {decision.decidedBy}
                </span>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <Provenance project={project} level3={level3} />
      <Threads project={project} about={id} threads={threads} onWritten={changed} />
    </article>
  );
}
