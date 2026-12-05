import type { Planning } from "../../../shared/plans.ts";
import { FEATURES } from "../../../shared/roadmapCalls.ts";
import type { RoadmapInfo, RoadmapState, Roadmaps } from "../../../shared/roadmaps.ts";
import { count } from "../../parts/count.ts";
import { REWORK_STATES } from "./roadmapWords.ts";

interface Props {
  readonly rework: RoadmapInfo;
  readonly state: RoadmapState;
  readonly roadmaps: Roadmaps;
  readonly planning: Planning;
}
// The head of a rework's roadmap: what it makes better, how far it is and whether it holds the
// building of the features, and its fixed checks, the contracts of the features.
export function ReworkHead({ rework, state, roadmaps, planning }: Props) {
  const checks = roadmaps
    .parts(FEATURES)
    .filter((part) => part.state === "on" || part.state === "later")
    .flatMap((part) => {
      const lines = planning.contracts.get(part.id)?.lines ?? [];
      return lines.length > 0
        ? [{ id: part.id, name: planning.names.get(part.id) ?? "", lines }]
        : [];
    });
  return (
    <section class="rework-head">
      <p>{rework.text}</p>
      <p class="meta">
        A rework changes the code as it is, in stages cut by the code. It changes nothing a person
        who uses the project notices.
      </p>
      <p class="step-chip" data-done={state === "done" ? "" : undefined}>
        {REWORK_STATES[state]}
      </p>
      <details class="rework-checks">
        <summary>
          Fixed checks: {count(checks.length, "contract")} of the features, which every stage leaves
          true
        </summary>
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
