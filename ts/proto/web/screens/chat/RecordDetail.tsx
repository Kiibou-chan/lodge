import { confirmRecord, type Shown } from "../../api/records.ts";
import { Button } from "../../parts/Button.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { Threads } from "../../parts/Threads.tsx";
import { useAction } from "../../parts/useAction.ts";
import { answered } from "../../state/waiting.ts";
import { standingOf } from "./standing.ts";
import type { Recorded } from "./view.ts";

// What is written when she confirms a record with one click.
const CONFIRMED = "Confirmed beside the project chat.";
// Whether two lines say the same but for the closing mark.
const same = (a: string, b: string) => a.replace(/[.!?]+$/u, "") === b.replace(/[.!?]+$/u, "");

// How she gave an answer a record rests on: the session words the offered choices, so one she only
// took is not her wording.
const howAnswered = ({ picks, own }: Recorded["rests"][number]) =>
  own === ""
    ? picks.length === 1
      ? "An offered choice you took"
      : "Offered choices you took"
    : picks.length === 0
      ? "Your own words"
      : "Offered choices you took, with your own words";

interface Props {
  readonly project: string;
  readonly item: Recorded;
  readonly shown: Shown;
  // The entry it was opened from, where the record has several: that entry shows, and the record
  // as what it comes from.
  readonly entry?: string;
  // The names of the project's parts.
  readonly parts: ReadonlyMap<string, string>;
  readonly onChanged: () => void;
}
// A record the chat wrote down, opened beside it: what it says, the words it rests on, how far it
// stands, and its threads, with a field that opens another.
export function RecordDetail({ project, item, shown, entry: from, parts, onChanged }: Props) {
  const several = item.entries.length > 1;
  const one = several ? item.entries.find((each) => each.key === from) : undefined;
  const others = item.entries.filter((each) => each !== one).map((each) => each.title);
  const action = useAction("The record was not changed");
  const standing = standingOf(item, shown);
  const { level1: record, level3, threads } = shown;
  return (
    <div class="record-detail">
      <p class="detail-head">
        <span class="kind" data-tone={standing.tone}>
          {standing.title}
        </span>
        <Ref
          project={project}
          id={one?.key ?? record.id}
          title={one ? "Open the entry" : "Open the record"}
        />
      </p>
      {one ? (
        <>
          {one.text !== null && !same(one.text, one.title) && <p>{one.text}</p>}
          <p class="meta">
            From the decision <Ref project={project} id={record.id} title={record.title} />, which
            also made {listed(others)}.
          </p>
        </>
      ) : (
        !same(record.statement, record.title) && <p>{record.statement}</p>
      )}
      {item.rests.map((each) => (
        <div key={each.question} class="detail-rests">
          <p class="meta">{each.question}</p>
          <blockquote class="detail-quote">
            {[...each.picks, each.own].filter(Boolean).join("\n")}
          </blockquote>
          <p class="meta">{howAnswered(each)}</p>
        </div>
      ))}
      {item.rests.length === 0 && level3.quote && (
        <div class="detail-rests">
          <blockquote class="detail-quote">{level3.quote.text}</blockquote>
          <p class="meta">{item.merged ? "From your earlier answers" : "From your message"}</p>
        </div>
      )}
      {several && !one && (
        <section class="detail-entries">
          <h3 class="label">Entries · {item.entries.length}</h3>
          <ul>
            {item.entries.map((entry) => (
              <li key={entry.key}>
                <Ref project={project} id={entry.key} title={entry.title} />
                {entry.text !== null && !same(entry.text, entry.title) && <p>{entry.text}</p>}
                <p class="meta">
                  {[entry.part, ...entry.also]
                    .flatMap((part) => parts.get(part ?? "") ?? [])
                    .join(", ") || "No part"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shown.confirmable && !item.running && (
        <div class="button-row detail-moves">
          <Button
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                await answered(confirmRecord(project, record.id, CONFIRMED));
                onChanged();
              })
            }
          >
            {several ? `Confirm all ${item.entries.length} entries` : "Confirm"}
          </Button>
        </div>
      )}
      <Failure of={action} />
      <Threads project={project} about={record.id} threads={threads} onWritten={onChanged} />
    </div>
  );
}
