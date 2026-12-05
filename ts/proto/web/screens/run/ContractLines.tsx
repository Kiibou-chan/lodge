import { lineMark } from "../../../shared/lines.ts";
import type { Contract } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { CHANGE_WORDS, FIXED_LINE } from "./roundWords.ts";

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
  // Whether it is the contract of a stage of a rework, which every feature contract holds for.
  readonly stage?: boolean;
}
// The lines of a contract as cards with their marks: what a part or subpart can do when it is
// built, and what a reader could expect of it that another part covers. A contract without a go
// is drawn as a draft. In a later round each line says how it stands against what is built, and
// the lines the round takes out follow.
export function ContractLines({ contract, parts, sources, limit, stage }: Props) {
  const shown = limit === undefined ? contract.lines : contract.lines.slice(0, limit);
  const more = contract.lines.length - shown.length;
  return (
    <>
      <ol class={contract.state === "accepted" ? "contract-lines" : "contract-lines draft-lines"}>
        {stage && (
          <li class="contract-given">
            <span class="plan-mark">Given</span>
            <span>{FIXED_LINE}</span>
          </li>
        )}
        {shown.map((line, at) => (
          <li key={line.text} data-fresh={line.fresh ? "" : undefined}>
            <span class="plan-mark">{lineMark(at + 1)}</span>
            <span>
              {line.text}
              {line.change && (
                <span class="tag" data-change={line.change.kind}>
                  {CHANGE_WORDS[line.change.kind]}
                </span>
              )}
            </span>
            {sources && (
              <span class="meta">
                {line.from.length === 0
                  ? "written by the session"
                  : `from ${count(line.from.length, "entry", "entries")}`}
                {line.change?.before != null && ` · built as: ${line.change.before}`}
                {line.fresh &&
                  contract.since !== null &&
                  contract.since !== "round" &&
                  line.change === null &&
                  ` · ${SINCE[contract.since]}`}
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
      {contract.removed.map((line) => (
        <p key={line.text} class="meta contract-removed">
          Taken out of what is built: <s>{line.text}</s>
        </p>
      ))}
      {contract.elsewhere.map((each) => (
        <p key={each.text} class="meta">
          Covered by another part: {each.text}, in “{parts.get(each.part) ?? ""}”.
        </p>
      ))}
    </>
  );
}
