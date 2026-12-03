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
}
// The lines of a contract: what a part or subpart can do when it is built, and what a reader
// could expect of it that another part covers.
export function ContractLines({ contract, parts, sources }: Props) {
  return (
    <>
      <ul class="contract-lines">
        {contract.lines.map((line) => (
          <li key={line.text} data-fresh={line.fresh ? "" : undefined}>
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
      </ul>
      {contract.elsewhere.map((each) => (
        <p key={each.text} class="meta">
          Covered by another part: {each.text}, in “{parts.get(each.part) ?? ""}”.
        </p>
      ))}
    </>
  );
}
