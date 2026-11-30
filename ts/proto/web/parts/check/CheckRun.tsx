import type { CheckedRun } from "../../api/writing.ts";
import { Fold } from "../Fold.tsx";
import { TextForm } from "../TextForm.tsx";
import { useAction } from "../useAction.ts";
import { Findings } from "./Findings.tsx";
import { WordDiff } from "./WordDiff.tsx";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

// One check in the order it ran: each draft with what was found in it, then the published text and
// what still stands. A draft is marked against the one before it.
interface Props {
  readonly check: CheckedRun;
  // The text as the agent published it.
  readonly text: string;
  readonly onRevise: (text: string) => Promise<unknown>;
}
export function CheckRun({ check, text, onRevise }: Props) {
  const revising = useAction();
  const drafts = check.rounds.map((round) => round.text);
  const last = drafts.at(-1) ?? check.final;
  return (
    <div class="check-run">
      {check.rounds.map((round, index) => (
        <Fold key={round.text} name={`round/${index}`} class="round" open={index === 0}>
          <summary>
            {index === 0 ? "First draft" : `Redraft ${index}`} ·{" "}
            {count(round.findings.length, "finding")}
          </summary>
          <WordDiff before={drafts[index - 1] ?? round.text} after={round.text} />
          <Findings findings={round.findings} />
        </Fold>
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
      {check.revision === null ? (
        <Fold name="revise" class="round">
          <summary>Revise it yourself</summary>
          <TextForm
            label="Your wording, which is not checked"
            submit="Use your wording"
            rows={6}
            initial={text}
            action={revising}
            onSubmit={onRevise}
          />
          {revising.error && <p class="error">{revising.error}</p>}
        </Fold>
      ) : (
        <section>
          <h4>Your revision</h4>
          <WordDiff before={text} after={check.revision} />
        </section>
      )}
    </div>
  );
}
