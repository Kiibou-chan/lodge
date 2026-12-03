import { CircleCheck, CircleHelp } from "lucide-preact";
import type { Summary } from "../../api/records.ts";
import { count } from "../../parts/count.ts";
import { sentence } from "../../parts/sentence.ts";
import { openFlags } from "./flags.ts";
import type { Placing } from "./placing.ts";
import { Unfolding } from "./Unfolding.tsx";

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
// One specification entry on its area's page, with how far it stands and the parts of the project
// it belongs to.
export function AreaEntry({ entry, placing, parts, ...rest }: Props) {
  const flags = openFlags(entry);
  const waits = flags.length > 0;
  const facts = [
    waits && (placing?.assumed ? "Assumed by the session" : sentence(flags.join(" · "))),
    placing && placing.decisions > 1 && `From ${count(placing.decisions, "decision")}`,
  ].filter(Boolean);
  return (
    <Unfolding
      {...rest}
      record={entry}
      mark={waits ? CircleHelp : CircleCheck}
      markLabel={waits ? "Not confirmed" : "Confirmed"}
      tone={waits ? "held" : "go"}
    >
      {parts.length > 0 && <span class="row-meta">{parts.join(" · ")}</span>}
      {facts.length > 0 && (
        <span class={`row-meta${waits ? " flagged" : ""}`}>{facts.join(" · ")}</span>
      )}
    </Unfolding>
  );
}
