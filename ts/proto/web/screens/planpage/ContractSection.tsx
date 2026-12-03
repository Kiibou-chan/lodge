import { lineMark, linesOf } from "../../../shared/lines.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count } from "../../parts/count.ts";
import { Ref } from "../../parts/Ref.tsx";
import { needWords } from "../run/words.ts";
import { CheckMark } from "../shape/CheckMark.tsx";
import type { Found } from "./checkFound.ts";
import { LineTrail } from "./LineTrail.tsx";
import type { Trail } from "./lineTrail.ts";
import { NeedKind } from "./NeedKind.tsx";
import { PlanSection } from "./PlanSection.tsx";
import { gateWords } from "./words.ts";

// The plain check's words for a line no row works on, which the line says in its own words.
const UNWORKED = "No row works on this line.";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  readonly found: readonly Found[];
  // The line picked to follow over the page, and what serves it.
  readonly trail: Trail | null;
  readonly onPick: (line: number | null) => void;
  readonly onChanged: () => void;
}
// What the plan can do when it is built, line by line: each line with its mark, the entries it
// comes from, the rows that work on it and how many of them are built, and what a check found;
// then what another part covers, and what the plan needs of other parts.
export function ContractSection({
  project,
  planning,
  plan,
  found,
  trail,
  onPick,
  onChanged,
}: Props) {
  const { contract } = plan;
  const numbers = new Map(plan.steps.map((step, at) => [step.id, at + 1]));
  const held = planning.holds(plan.of);
  const waiting = new Set([...held.plan, ...held.shape, ...held.build].map((hold) => hold.on));
  return (
    <PlanSection id="plan-contract" stands={gateWords(contract)}>
      {contract.lines.length === 0 && (
        <p class="meta">The session writes the contract first, in the planning chat.</p>
      )}
      <ol class="plan-lines">
        {linesOf(plan).map((line) => {
          const rows = new Set(line.rows.map((row) => row.step.id)).size;
          const fresh = contract.lines[line.line - 1]?.fresh === true;
          return (
            <li
              key={line.line}
              id={`line-${line.line}`}
              data-picked={trail?.line === line.line ? "" : undefined}
              data-bare={rows === 0 ? "" : undefined}
            >
              <button
                type="button"
                class="plan-mark plan-mark-pick"
                aria-pressed={trail?.line === line.line}
                title="Follow this line over the page"
                onClick={() => onPick(trail?.line === line.line ? null : line.line)}
              >
                {lineMark(line.line)}
              </button>
              <div class="plan-line-body">
                <p data-fresh={fresh ? "" : undefined}>
                  {line.text}{" "}
                  <CheckMark
                    texts={found
                      .filter(
                        (each) =>
                          each.about.kind === "line" &&
                          each.about.line === line.line &&
                          !(rows === 0 && each.by === "plain" && each.text === UNWORKED),
                      )
                      .map((each) => each.text)}
                  />
                </p>
                {trail?.line === line.line && <LineTrail trail={trail} numbers={numbers} />}
                <p class="meta plan-refs">
                  {line.from.length === 0 ? (
                    "Written by the session"
                  ) : (
                    <>
                      From:
                      {line.from.map((id) => (
                        <Ref key={id} project={project} id={id} />
                      ))}
                    </>
                  )}
                </p>
                <p class="meta">
                  {rows === 0 ? (
                    <span data-tone="question">No row works on it yet.</span>
                  ) : (
                    <>
                      Worked on by{" "}
                      {line.rows.map((row, at) => (
                        <span key={`${row.step.id}/${row.part}`}>
                          {at > 0 && ", "}
                          <a href={`#row-${row.step.id}`}>
                            {numbers.get(row.step.id)} {row.step.name}
                          </a>
                          {row.part !== null && ` (only: ${row.part})`}
                        </span>
                      ))}{" "}
                      · {line.built} of {count(rows, "row")} built
                    </>
                  )}
                </p>
                <SayAbout
                  about={{
                    key: `line-${line.line}`,
                    label: `Contract line ${lineMark(line.line)}`,
                    text: line.text,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ol>
      {contract.elsewhere.map((each) => (
        <p key={each.text} class="meta">
          Covered by another part: {each.text}, in “{planning.names.get(each.part) ?? ""}”.
        </p>
      ))}
      {plan.needs.length > 0 && (
        <>
          <h3>What it needs of others</h3>
          <ul class="plan-needs">
            {plan.needs.map((need) => (
              <li key={need.on}>
                Needs {needWords(planning.names.get(need.on) ?? need.on, need.of)}
                <NeedKind
                  project={project}
                  thread={plan.of}
                  of={plan.of}
                  on={need.on}
                  kind={need.of}
                  name={planning.names.get(need.on) ?? need.on}
                  onChanged={onChanged}
                />
                <span class="step-chip" data-done={waiting.has(need.on) ? undefined : ""}>
                  {waiting.has(need.on) ? "Not there yet" : "Ready"}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </PlanSection>
  );
}
