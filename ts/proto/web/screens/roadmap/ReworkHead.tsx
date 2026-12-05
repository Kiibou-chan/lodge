import { fixedChecks } from "../../../shared/fixedChecks.ts";
import type { Planning } from "../../../shared/plans.ts";
import type { RoadmapInfo, RoadmapState } from "../../../shared/roadmaps.ts";
import { REWORK_STATES } from "./roadmapWords.ts";

interface Props {
  readonly rework: RoadmapInfo;
  readonly state: RoadmapState;
  readonly planning: Planning;
}
// The head of a rework's roadmap: what it makes better, how far it is and whether it holds the
// building of the features, and its fixed checks, the contracts of the features.
export function ReworkHead({ rework, state, planning }: Props) {
  const checks = fixedChecks(planning);
  return (
    <section class="rework-head">
      <p>{rework.text}</p>
      <p class="meta">
        A rework changes the code as it is, in stages divided along the code. A person who uses the
        project notices no change.
      </p>
      <p class="step-chip" data-done={state === "done" ? "" : undefined}>
        {REWORK_STATES[state]}
      </p>
      <details class="rework-checks">
        <summary>Contracts of the features that every stage keeps true: {checks.length}</summary>
        {checks.length === 0 ? (
          <p class="meta">The features have no contract yet.</p>
        ) : (
          <ul>
            {checks.map((each) => (
              <li key={each.id}>
                <strong>{each.name}</strong>
                <ul>
                  {each.lines.map((line) => (
                    <li key={line.text}>{line.text}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
