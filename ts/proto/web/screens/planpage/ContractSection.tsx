import { lineMark, linesOf } from "../../../shared/lines.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { needWords } from "../run/words.ts";
import { CheckMark } from "../shape/CheckMark.tsx";
import type { Found } from "./checkFound.ts";
import { LineTrail } from "./LineTrail.tsx";
import type { Trail } from "./lineTrail.ts";
import { NeedKind } from "./NeedKind.tsx";
import { PlanSection } from "./PlanSection.tsx";
import { authorWords } from "./words.ts";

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
  const lines = linesOf(plan);
  const authors = authorWords(lines);
  // One source for every line is said once, under the lines.
  const [first] = lines;
  const shared =
    first && lines.length > 1 && first.from.length > 0
      ? lines.every((line) => line.from.join() === first.from.join())
      : false;
  // Not hers to accept yet: the detail questions are still open, and their answers can change it.
  const draft = contract.state !== "accepted" && planning.questions(plan.of).stage !== "done";
  return (
    <PlanSection id="plan-contract" empty={contract.lines.length === 0}>
      {contract.lines.length === 0 && (
        <p class="meta">The session writes the contract first, in the planning chat.</p>
      )}
      {authors && <p class="meta">{authors}</p>}
      <ol class={draft ? "plan-lines draft-lines" : "plan-lines"}>
        {lines.map((line) => {
          const rows = new Set(line.rows.map((row) => row.step.id)).size;
          const fresh = contract.lines[line.line - 1]?.fresh === true;
          return (
            <li
              key={line.line}
              id={`line-${line.line}`}
              data-picked={trail?.line === line.line ? "" : undefined}
              data-bare={rows === 0 ? "" : undefined}
            >
              <span class="plan-mark">{lineMark(line.line)}</span>
              <div class="plan-line-body">
                <p data-fresh={fresh ? "" : undefined}>
                  {line.text}{" "}
                  <CheckMark
                    texts={found
                      .filter((each) => each.about.kind === "line" && each.about.line === line.line)
                      .map((each) => each.text)}
                  />
                </p>
                {trail?.line === line.line && <LineTrail trail={trail} numbers={numbers} />}
                {line.from.length > 0 && !shared && (
                  <p class="meta plan-refs">
                    From:
                    {line.from.map((id) => (
                      <Ref key={id} project={project} id={id} />
                    ))}
                  </p>
                )}
                {rows > 0 && (
                  <button
                    type="button"
                    class="link plan-follow"
                    aria-pressed={trail?.line === line.line}
                    onClick={() => onPick(trail?.line === line.line ? null : line.line)}
                  >
                    {trail?.line === line.line
                      ? "Remove the marks"
                      : "Mark what works on this line"}
                  </button>
                )}
                <SayAbout
                  about={{
                    key: `line-${line.line}`,
                    label: `Contract line ${lineMark(line.line)}`,
                    text: line.text,
                  }}
                />
              </div>
              {rows > 0 && (
                <ul class="plan-wired" aria-label={`Rows that work on ${lineMark(line.line)}`}>
                  {line.rows.map((row) => (
                    <li key={`${row.step.id}/${row.part}`}>
                      <a
                        href={`#row-${row.step.id}`}
                        data-built={row.step.state === "built" ? "" : undefined}
                      >
                        {numbers.get(row.step.id)} {row.step.name}
                        {row.part !== null && ` (only: ${row.part})`}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {shared && first && (
        <p class="meta plan-refs">
          Every line comes from:
          {first.from.map((id) => (
            <Ref key={id} project={project} id={id} />
          ))}
        </p>
      )}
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
