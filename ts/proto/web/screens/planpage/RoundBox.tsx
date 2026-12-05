import { lineMark } from "../../../shared/lines.ts";
import type { Plan } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { stamp } from "../../parts/stamp.ts";
import { AgainForm } from "../roadmap/AgainForm.tsx";
import { roundWords } from "../run/roundWords.ts";

interface Props {
  readonly project: string;
  readonly plan: Plan;
  // What the part is called: part, or stage of a rework.
  readonly noun: string;
  // Whether the part is on its roadmap; one set aside is not taken up again.
  readonly on: boolean;
  readonly onChanged: () => void;
}
// The rounds of a part's plan: what the round it is in is for, the start of a further round once
// it is built while it is on its roadmap, and each earlier round folded with its contract and
// when it was built. Nothing for a subpart, nor for a part in its first round before it is built.
export function RoundBox({ project, plan, noun, on, onChanged }: Props) {
  if (plan.parent !== null || (plan.again === null && plan.state !== "built")) return null;
  return (
    <section class="plan-round">
      {plan.again && (
        <>
          <p>
            <strong>{roundWords(plan.round)}</strong> {plan.again.text}
          </p>
          <p class="meta">
            Started on {stamp(plan.again.at)}, from what is built. It covers only what changes.
          </p>
        </>
      )}
      {plan.state === "built" && on && (
        <AgainForm
          project={project}
          part={plan.part}
          round={plan.round + 1}
          noun={noun}
          onChanged={onChanged}
        />
      )}
      {plan.earlier.map((round) => (
        <details key={round.round} class="plan-round-earlier">
          <summary>
            {roundWords(round.round)} ·{" "}
            {round.built === null ? "nothing built" : `built ${stamp(round.built)}`} ·{" "}
            {count(round.steps.length, "step")}
          </summary>
          {round.text !== "" && <p>{round.text}</p>}
          <ol class="contract-lines">
            {round.lines.map((line, at) => (
              <li key={line.text}>
                <span class="plan-mark">{lineMark(at + 1)}</span>
                <span>{line.text}</span>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </section>
  );
}
