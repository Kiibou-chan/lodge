import { CircleCheck, CircleHelp } from "lucide-preact";
import { useEffect, useRef } from "preact/hooks";
import { Link } from "wouter-preact";
import { type Summary, showRecord } from "../../api/records.ts";
import { CheckedText } from "../../parts/check/CheckedText.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { recordPath } from "../../parts/RecordLink.tsx";
import { sentence } from "../../parts/sentence.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { person } from "../../state/person.ts";
import { openFlags } from "./flags.ts";
import type { Placing } from "./placing.ts";
import { RecordLevels } from "./RecordLevels.tsx";

interface Props {
  readonly project: string;
  readonly entry: Summary;
  readonly open: boolean;
  // Where closing the entry leads: its area's page.
  readonly closed: string;
  readonly depth: number;
  // What the project's chat knows about the entry, where it has a chat.
  readonly placing: Placing | undefined;
  // The names of the parts it belongs to, where the page is not a part's.
  readonly parts: readonly string[];
  readonly onChanged: () => void;
}
const plain = (text: string) => text.replace(/[.\s]+$/u, "").toLowerCase();

// One specification entry on its area's page, readable without opening it: its title, its
// statement, how far it stands, and the parts of the project it belongs to. Opened, it shows
// under itself what its own page would.
export function AreaEntry(props: Props) {
  const { project, entry, open, closed, depth, placing, parts } = props;
  const flags = openFlags(entry);
  const waits = flags.length > 0;
  const Mark = waits ? CircleHelp : CircleCheck;
  const facts = [
    waits && (placing?.assumed ? "Assumed by the session" : sentence(flags.join(" · "))),
    placing && placing.decisions > 1 && `From ${count(placing.decisions, "decision")}`,
  ].filter(Boolean);
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) item.current?.scrollIntoView({ block: "nearest" });
  }, [open]);
  return (
    <li ref={item} class="area-entry" data-open={open || undefined} style={{ "--depth": depth }}>
      <Link
        href={open ? closed : recordPath(project, entry.id)}
        class={`row entry-row${open ? " active" : ""}${entry.status === "current" ? "" : " faded"}`}
        data-tone={waits ? "held" : "go"}
        aria-expanded={open}
      >
        <Mark size={15} aria-label={waits ? "Not confirmed" : "Confirmed"} />
        <span class="entry-text">
          <span class="row-line entry-title">{entry.title}</span>
          {plain(entry.statement) !== plain(entry.title) && (
            <span class="entry-statement">{entry.statement}</span>
          )}
          {parts.length > 0 && <span class="row-meta">{parts.join(" · ")}</span>}
          {facts.length > 0 && (
            <span class={`row-meta${waits ? " flagged" : ""}`}>{facts.join(" · ")}</span>
          )}
        </span>
      </Link>
      {open && (
        <Memory at={`record/${project}/${entry.id}`}>
          <Opened {...props} />
        </Memory>
      )}
    </li>
  );
}

// What an open entry shows under its statement.
function Opened({ project, entry, onChanged }: Props) {
  const shown = useLoad(
    () => showRecord(project, entry.id),
    [project, entry.id],
    "The entry did not load",
  );
  if (shown.error) return <Failure of={shown} />;
  if (!shown.data || shown.data.level1.id !== entry.id) return null;
  return (
    <div class="entry-detail">
      {entry.decidedBy !== person.value && (
        <CheckedText project={project} target={entry.id} text={entry.statement}>
          {(text) => (text === entry.statement ? null : <p class="statement">{text}</p>)}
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
