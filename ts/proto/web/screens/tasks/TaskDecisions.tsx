import type { TaskDecision } from "../../api/tasks.ts";
import { Ref } from "../../parts/Ref.tsx";

interface Props {
  readonly project: string;
  readonly decisions: readonly TaskDecision[];
}
export function TaskDecisions({ project, decisions }: Props) {
  return (
    <section>
      <h3>Decisions</h3>
      {decisions.length === 0 ? (
        <p class="meta">
          No decisions yet. A decision made while working on this task is listed here.
        </p>
      ) : (
        <ul class="cards">
          {decisions.map((decision) => (
            <li key={decision.id} class="card">
              <Ref project={project} id={decision.id} title={decision.title} />
              <span class="meta">
                {decision.decidedBy} · {decision.date.slice(0, 10)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
