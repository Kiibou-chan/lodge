import { CircleCheck, CircleHelp } from "lucide-preact";
import { Link } from "wouter-preact";
import type { Summary } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { recordPath } from "../../parts/RecordLink.tsx";
import { sentence } from "../../parts/sentence.ts";
import { openFlags } from "./flags.ts";
import type { Placing } from "./placing.ts";

interface Props {
  readonly project: string;
  readonly entry: Summary;
  readonly active: boolean;
  readonly depth?: number;
  // What the project's chat knows about the entry, where it has a chat.
  readonly placing: Placing | undefined;
  // The names of the parts it belongs to, where the list is not grouped by them.
  readonly parts: readonly string[];
}
const plain = (text: string) => text.replace(/[.\s]+$/u, "").toLowerCase();

// One specification entry in the outline, readable without opening it: its title, its statement,
// how far it stands, and the parts of the project it belongs to.
export function EntryRow({ project, entry, active, depth = 0, placing, parts }: Props) {
  const flags = openFlags(entry);
  const waits = flags.length > 0;
  const Mark = waits ? CircleHelp : CircleCheck;
  const facts = [
    waits && (placing?.assumed ? "Assumed by the session" : sentence(flags.join(" · "))),
    placing && placing.decisions > 1 && `From ${count(placing.decisions, "decision")}`,
  ].filter(Boolean);
  return (
    <li>
      <Link
        href={recordPath(project, entry.id)}
        class={`row entry-row${active ? " active" : ""}${entry.status === "current" ? "" : " faded"}`}
        style={{ "--depth": depth }}
        data-tone={waits ? "held" : "go"}
        aria-current={active ? "true" : undefined}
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
    </li>
  );
}
