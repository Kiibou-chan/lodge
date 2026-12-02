import { useRef } from "preact/hooks";
import { checkAgain } from "../../api/chat.ts";
import type { Shown } from "../../api/records.ts";
import { Button } from "../../parts/Button.tsx";
import { listed } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { useAction } from "../../parts/useAction.ts";
import { FollowedMark } from "./FollowedMark.tsx";
import { standingOf } from "./standing.ts";
import type { Recorded } from "./view.ts";

interface Props {
  readonly project: string;
  readonly item: Recorded;
  readonly onChanged: () => void;
  // The record as the server shows it, once read.
  readonly shown: Shown | undefined;
  readonly picked: boolean;
  readonly onPick: () => void;
  // A `ref` that reports the line as seen once it shows.
  readonly watch: ((element: Element | null) => void) | null;
}
// A record where it came up in the chat, as one line: its title, and a few words only while it
// does not stand. The record itself opens beside the chat. Under it, what the check against her
// words found while she has not confirmed the record; a check that failed can be run again. Under
// a record the session concluded itself, what a check found a user of the project would notice.
export function RecordLine({ project, item, shown, picked, onPick, watch, onChanged }: Props) {
  const action = useAction("The record was not checked");
  const check = item.replaced || !shown?.confirmable ? null : item.check;
  const notes = [
    ...(item.replaced || !shown?.confirmable
      ? []
      : item.noticed.map((each) => `This may be yours to decide. ${each}`)),
    ...(check?.findings.map((finding) => finding.text) ?? []),
    ...(check?.outcome === "failed" ? ["Check failed. The record is not confirmed."] : []),
    ...(check && item.settles ? ["Its open point stays open until you confirm the record."] : []),
  ];
  // New for as long as the page stays open, so that the mark does not vanish under her eyes.
  const fresh = useRef(!item.seen).current;
  const standing = standingOf(item, shown);
  return (
    <>
      <span class="record-row">
        <button
          type="button"
          id={item.id}
          ref={watch}
          class="record-line"
          data-tone={standing.tone}
          aria-pressed={picked}
          onClick={onPick}
        >
          <standing.icon size={14} aria-label={standing.title} />
          <span>
            {shown?.level1.title ?? ""}
            {item.entries.length > 1 && `: ${listed(item.entries.map((each) => each.title))}`}
          </span>
          {standing.note && <span class="meta">{standing.note}</span>}
          {fresh && <span class="fresh">New</span>}
        </button>
        <FollowedMark follows={item.replaced ? null : item.follows} />
      </span>
      <PartNotes notes={notes} />
      {check?.outcome === "failed" && (
        <span class="check-again">
          <Button
            disabled={action.pending}
            onClick={() =>
              void action.run(async () => {
                await checkAgain(project, "record", item.record);
                onChanged();
              })
            }
          >
            {action.pending ? "Checking…" : "Check again"}
          </Button>
        </span>
      )}
      <Failure of={action} />
    </>
  );
}
