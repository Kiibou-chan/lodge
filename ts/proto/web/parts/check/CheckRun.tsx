import type { CheckedRun } from "../../api/writing.ts";
import { Findings } from "./Findings.tsx";
import { WordDiff } from "./WordDiff.tsx";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// One check in the order it ran: each draft with what was found in it, then the published text and
// what still stands. A draft is marked against the one before it.
export function CheckRun({ check }: { readonly check: CheckedRun }) {
  const drafts = check.rounds.map((round) => round.text);
  const last = drafts.at(-1) ?? check.final;
  return (
    <div class="check-run">
      {check.rounds.map((round, index) => (
        <details key={round.text} class="round" open={index === 0}>
          <summary>
            {index === 0 ? "First draft" : `Redraft ${index}`} ·{" "}
            {count(round.findings.length, "finding")}
          </summary>
          <WordDiff before={drafts[index - 1] ?? round.text} after={round.text} />
          <Findings findings={round.findings} />
        </details>
      ))}
      <section>
        <h4>
          Published ·{" "}
          {check.left.length > 0 ? `${count(check.left.length, "finding")} left` : "nothing left"}
        </h4>
        <WordDiff before={last} after={check.final} />
        <Findings findings={check.left} />
        <ul class="meta">
          {check.left.length > 0 && (
            <li>The agent had used its {count(check.limit, "redraft")}.</li>
          )}
          {check.kept.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
