import { useRef, useState } from "preact/hooks";
import type { Recorded } from "../../api/chat.ts";
import { confirmRecord, type Shown } from "../../api/records.ts";
import { askAbout } from "../../api/threads.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { Threads } from "../../parts/Threads.tsx";
import { useAction } from "../../parts/useAction.ts";
import { person } from "../../state/person.ts";
import { answered } from "../../state/waiting.ts";
import { standingOf } from "./standing.ts";

// What is written when she confirms or marks a card with one click.
const CONFIRMED = "Confirmed on its card in the project chat.";
const UNCLEAR = "This is unclear to me.";
// Whether two lines of a card say the same but for the closing mark.
const same = (a: string, b: string) => a.replace(/[.!?]+$/u, "") === b.replace(/[.!?]+$/u, "");

interface Props {
  readonly project: string;
  readonly item: Recorded;
  // The record as the server shows it, once read.
  readonly shown: Shown | undefined;
  readonly onChanged: () => void;
}
// A record where it came up in the talk: what it says, the words it rests on, how far it stands,
// and the two ways to object. Its threads fold open under it.
export function RecordCard({ project, item, shown, onChanged }: Props) {
  const action = useAction("The record was not changed");
  const [objecting, setObjecting] = useState(false);
  // New for as long as the page stays open, so that the mark does not vanish under her eyes.
  const fresh = useRef(!item.seen).current;
  const standing = standingOf(item, shown);
  const write = (task: () => Promise<unknown>) =>
    action.run(async () => {
      await answered(task());
      onChanged();
    });
  if (!shown) return <div class="record-card" data-tone={standing.tone} />;
  const { level1: record, level3, threads } = shown;
  const me = person.value ?? "";
  return (
    <div class="record-card" data-tone={standing.tone}>
      <p class="card-head">
        <span class="kind" data-tone={standing.tone}>
          <standing.icon size={14} aria-hidden="true" />
          {standing.title}
        </span>
        {fresh && <span class="fresh">New</span>}
        <span class="meta">{item.area}</span>
        <Ref project={project} id={record.id} title="Open the record" />
      </p>
      <p class="card-title">{record.title}</p>
      {!same(record.statement, record.title) && <p>{record.statement}</p>}
      {level3.quote && !same(level3.quote.text, record.statement) && (
        <blockquote class="card-quote">{level3.quote.text}</blockquote>
      )}
      <div class="button-row card-moves">
        {shown.confirmable && (
          <Button
            disabled={action.pending}
            onClick={() => void write(() => confirmRecord(project, record.id, CONFIRMED))}
          >
            Confirm
          </Button>
        )}
        <Button variant="quiet" disabled={action.pending} onClick={() => setObjecting(!objecting)}>
          Mark as wrong
        </Button>
        <Button
          variant="quiet"
          disabled={action.pending}
          onClick={() => void write(() => askAbout(project, record.id, me, UNCLEAR))}
        >
          Mark as confusing
        </Button>
      </div>
      {objecting && (
        <TextForm
          label="What is wrong with it"
          submit="Open a thread"
          action={action}
          onSubmit={async (text) => {
            await answered(askAbout(project, record.id, me, text, "doubt"));
            setObjecting(false);
            onChanged();
          }}
        />
      )}
      <Failure of={action} />
      {threads.length > 0 && (
        <Fold name="threads" class="card-threads" open>
          <summary>
            {threads.length} {threads.length === 1 ? "thread" : "threads"} on this record
          </summary>
          <Threads
            project={project}
            about={record.id}
            threads={threads}
            onWritten={onChanged}
            closed
          />
        </Fold>
      )}
    </div>
  );
}
