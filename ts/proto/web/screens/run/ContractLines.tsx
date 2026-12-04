import { lineMark } from "../../../shared/lines.ts";
import type { Contract } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";

const SINCE = {
  roadmap: "added after you accepted the roadmap",
  plan: "added after the plan above was accepted",
  contract: "changed after the contract was accepted",
} as const;

interface Props {
  readonly contract: Contract;
  // The names of the project's parts, for what another part covers.
  readonly parts: ReadonlyMap<string, string>;
  // Whether each line says where it comes from, as the card that asks for a go does.
  readonly sources?: boolean;
  // How many lines are shown at most, where the rest is on the plan's page.
  readonly limit?: number | undefined;
}
// The lines of a contract as cards with their marks: what a part or subpart can do when it is
// built, and what a reader could expect of it that another part covers. A contract without a go
// is drawn as a draft.
export function ContractLines({ contract, parts, sources, limit }: Props) {
  const shown = limit === undefined ? contract.lines : contract.lines.slice(0, limit);
  const more = contract.lines.length - shown.length;
  return (
    <>
      <ol class={contract.state === "accepted" ? "contract-lines" : "contract-lines draft-lines"}>
        {shown.map((line, at) => (
          <li key={line.text} data-fresh={line.fresh ? "" : undefined}>
            <span class="plan-mark">{lineMark(at + 1)}</span>
            <span>{line.text}</span>
            {sources && (
              <span class="meta">
                {line.from.length === 0
                  ? "written by the session"
                  : `from ${count(line.from.length, "entry", "entries")}`}
                {line.fresh && contract.since && ` · ${SINCE[contract.since]}`}
              </span>
            )}
          </li>
        ))}
      </ol>
      {more > 0 && (
        <p class="meta">
          {more} more {more === 1 ? "line" : "lines"} on the plan's page
        </p>
      )}
      {contract.elsewhere.map((each) => (
        <p key={each.text} class="meta">
          Covered by another part: {each.text}, in “{parts.get(each.part) ?? ""}”.
        </p>
      ))}
    </>
  );
}
