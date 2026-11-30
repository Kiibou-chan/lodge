import type { TaskDecision } from "../../api/tasks.ts";
import { RecordLink } from "../../parts/RecordLink.tsx";

interface Props {
  readonly project: string;
  readonly decisions: readonly TaskDecision[];
}
export function TaskDecisions({ project, decisions }: Props) {
  return (
    <section>
      <h3>Decisions</h3>
      {decisions.length === 0 ? (
        <p class="meta">No decision was made in this task.</p>
      ) : (
        <ul class="cards">
          {decisions.map((decision) => (
            <li key={decision.id} class="card">
              <RecordLink project={project} id={decision.id}>
                {decision.title}
              </RecordLink>
              <span class="meta">
                {decision.decidedBy} · {decision.date.slice(0, 10)} · <code>{decision.id}</code>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
