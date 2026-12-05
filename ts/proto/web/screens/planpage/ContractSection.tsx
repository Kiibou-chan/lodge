import { Link } from "wouter-preact";
import { lineMark, linesOf } from "../../../shared/lines.ts";
import type { Plan, Planning } from "../../../shared/plans.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { TermText } from "../../parts/term/TermText.tsx";
import { CHANGE_WORDS, FIXED_LINE } from "../run/roundWords.ts";
import { needWords } from "../run/words.ts";
import { CheckMark } from "../shape/CheckMark.tsx";
import type { Found } from "./checkFound.ts";
import { LineTrail } from "./LineTrail.tsx";
import type { Trail } from "./lineTrail.ts";
import { NeedKind } from "./NeedKind.tsx";
import { PlanSection } from "./PlanSection.tsx";
import { rowHref } from "./stageLinks.ts";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  readonly found: readonly Found[];
  // The line picked to follow over the page, and what serves it.
  readonly trail: Trail | null;
  readonly onPick: (line: number | null) => void;
  readonly onChanged: () => void;
  // Whether it is the contract of a stage of a rework, which every feature contract holds for.
  readonly stage: boolean;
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
  stage,
}: Props) {
  const { contract } = plan;
  const numbers = new Map(plan.steps.map((step, at) => [step.id, at + 1]));
  const held = planning.holds(plan.of);
  const waiting = new Set([...held.plan, ...held.shape, ...held.build].map((hold) => hold.on));
  const lines = linesOf(plan);
  // One source for every line is said once, under the lines.
  const [first] = lines;
  const shared =
    first && lines.length > 1 && first.from.length > 0
      ? lines.every((line) => line.from.join() === first.from.join())
      : false;
  const sourced = lines.filter((line) => line.from.length > 0).length;
  // In a later round each line says how it stands against what is built instead.
  const round = contract.lines.some((line) => line.change !== null);
  const added = round ? 0 : contract.lines.filter((line) => line.fresh === true).length;
  const changes = (kind: "changed" | "new") =>
    contract.lines.filter((line) => line.change?.kind === kind).length;
  const noun = (n: number, one = "line", many = "lines") => (n === 1 ? one : many);
  const others = contract.elsewhere.length;
  const sums = [
    { n: lines.length, label: noun(lines.length), source: undefined },
    { n: sourced, label: `${noun(sourced)} from your records`, source: "record" },
    {
      n: lines.length - sourced,
      label: `${noun(lines.length - sourced)} written by the session`,
      source: "session",
    },
    { n: added, label: `${noun(added)} new since the roadmap`, source: undefined },
    {
      n: changes("changed"),
      label: `${noun(changes("changed"))} changed from what is built`,
      source: undefined,
    },
    { n: changes("new"), label: `${noun(changes("new"))} new in this round`, source: undefined },
    {
      n: contract.removed.length,
      label: `${noun(contract.removed.length)} taken out of what is built`,
      source: undefined,
    },
    {
      n: others,
      label: `${noun(others, "thing", "things")} covered by other parts`,
      source: undefined,
    },
  ].filter((each, at) => at === 0 || each.n > 0);
  // Not hers to accept yet: the detail questions are still open, and their answers can change it.
  const draft = contract.state !== "accepted" && planning.questions(plan.of).stage !== "done";
  return (
    <PlanSection id="plan-contract" empty={contract.lines.length === 0}>
      {contract.lines.length === 0 && <p class="meta">Start the contract in the contract chat.</p>}
      {lines.length > 0 && (
        <ul class="contract-sums" aria-label="The contract in numbers">
          {sums.map((each) => (
            <li key={each.label} data-source={each.source}>
              <strong>{each.n}</strong>
              {each.label}
            </li>
          ))}
        </ul>
      )}
      <ol class={draft ? "plan-lines draft-lines" : "plan-lines"}>
        {stage && lines.length > 0 && (
          <li class="contract-given">
            <span class="plan-mark">Given</span>
            <div class="plan-line-body">
              <p>{FIXED_LINE}</p>
              <p class="meta">Every stage of a rework leaves the features as they are.</p>
            </div>
          </li>
        )}
        {lines.map((line) => {
          const rows = new Set(line.rows.map((row) => row.step.id)).size;
          // Where most lines are new, the number above says so and the lines stay quiet.
          const fresh =
            !round && contract.lines[line.line - 1]?.fresh === true && added * 2 <= lines.length;
          const change = contract.lines[line.line - 1]?.change ?? null;
          return (
            <li
              key={line.line}
              id={`line-${line.line}`}
              data-picked={trail?.line === line.line ? "" : undefined}
              data-bare={rows === 0 ? "" : undefined}
              data-source={line.from.length > 0 ? "record" : "session"}
            >
              <span class="plan-mark">{lineMark(line.line)}</span>
              <div class="plan-line-body">
                <p data-fresh={fresh ? "" : undefined}>
                  <TermText text={line.text} />{" "}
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
                {(line.from.length === 0 || fresh || change) && (
                  <p class="plan-line-tags">
                    {change && (
                      <span class="tag" data-change={change.kind}>
                        {CHANGE_WORDS[change.kind]}
                      </span>
                    )}
                    {line.from.length === 0 && <span class="tag">Written by the session</span>}
                    {fresh && <span class="tag">New since the roadmap</span>}
                  </p>
                )}
                {change?.before != null && <p class="meta">Built as: {change.before}</p>}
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
                      <Link
                        href={rowHref(project, plan.of, row.step.id)}
                        data-built={row.step.state === "built" ? "" : undefined}
                      >
                        {numbers.get(row.step.id)} {row.step.name}
                        {row.part !== null && ` (only: ${row.part})`}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      {contract.removed.length > 0 && (
        <>
          <h3>Taken out of what is built</h3>
          <ul class="contract-removed">
            {contract.removed.map((line) => (
              <li key={line.text}>
                <s>{line.text}</s>
              </li>
            ))}
          </ul>
        </>
      )}
      {shared && first && (
        <p class="meta plan-refs">
          Every line comes from:
          {first.from.map((id) => (
            <Ref key={id} project={project} id={id} />
          ))}
        </p>
      )}
      {contract.elsewhere.length > 0 && (
        <>
          <h3>Covered by other parts</h3>
          <ul class="contract-elsewhere">
            {contract.elsewhere.map((each) => (
              <li key={each.text}>
                <strong>{planning.names.get(each.part) ?? ""}</strong>
                <p>{each.text}</p>
              </li>
            ))}
          </ul>
        </>
      )}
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
