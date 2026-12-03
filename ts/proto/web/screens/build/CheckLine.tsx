import type { BuildEntry } from "../../../shared/build.ts";
import { CHECK_WORDS, OUTCOME_WORDS } from "./words.ts";

type Check = Extract<BuildEntry, { kind: "check" }>;
interface Props {
  readonly check: Check;
  // The builder's answers to findings, by the finding's ID.
  readonly answers?: Readonly<Record<string, string>>;
}

// One check: what it asks, what it read, and what it found, with the builder's answer to each.
export function CheckLine({ check, answers = {} }: Props) {
  const outcome = OUTCOME_WORDS[check.outcome];
  return (
    <li class="build-check" data-outcome={check.outcome}>
      <div class="build-check-head">
        <span>{CHECK_WORDS[check.check]}</span>
        <span class="step-chip" data-tone={outcome.tone}>
          {outcome.text}
        </span>
      </div>
      <p class="meta">Read {check.read}</p>
      {check.found.length > 0 && (
        <ul class="build-found">
          {check.found.map((found) => (
            <li key={found.id}>
              <p class="build-found-text">
                {found.text}
                {found.about === "clash" && <span class="tag">A rule against your say</span>}
                {found.about === "hers" && <span class="tag">Your choice</span>}
              </p>
              {answers[found.id] !== undefined && (
                <p class="meta">The builder answered: {answers[found.id]}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
