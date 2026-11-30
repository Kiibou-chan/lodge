import { Link } from "wouter-preact";
import type { Session } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { launchPath } from "../../parts/sessionPaths.ts";

const MARK: Readonly<Record<string, string>> = { done: "✓", doing: "▸" };

interface CardProps {
  readonly project: string;
  readonly session: Session;
}
function SessionCard({ project, session }: CardProps) {
  const live = session.ended === null;
  return (
    <li class="card">
      <span class="meta">
        <span class="kind" data-tone={live ? "go" : undefined}>
          {live ? "Running" : "Ended"}
        </span>{" "}
        · {session.agent}
        {session.stamp && ` · ${session.stamp.step}`} · <Ref project={project} id={session.id} /> ·{" "}
        <Age at={session.ended?.at ?? session.started} />
      </span>
      {session.status && <p>{session.status}</p>}
      {session.steps.length > 0 && (
        <ol class="run-steps">
          {session.steps.map((step) => (
            <li key={step.text} data-state={step.state}>
              <span aria-hidden="true">{MARK[step.state] ?? "·"}</span> {step.text}
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}
interface Props {
  readonly project: string;
  readonly task: string;
  readonly sessions: readonly Session[];
}
export function Sessions({ project, task, sessions }: Props) {
  const newestFirst = [...sessions].reverse();
  return (
    <section>
      <h3>Sessions</h3>
      <Link href={launchPath(project, task)} class="btn btn-plain start-session">
        Start a session on this task
      </Link>
      {sessions.length === 0 ? (
        <p class="meta">No session has worked on this task.</p>
      ) : (
        <ul class="cards">
          {newestFirst.map((session) => (
            <SessionCard key={session.id} project={project} session={session} />
          ))}
        </ul>
      )}
    </section>
  );
}
