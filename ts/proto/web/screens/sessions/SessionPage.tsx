import { ChevronLeft } from "lucide-preact";
import { Link } from "wouter-preact";
import { readSession, stopSession } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { launchPath } from "../../parts/sessionPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { Composer } from "./Composer.tsx";
import { Conversation } from "./Conversation.tsx";
import { agentName, nameOf, stateOf } from "./states.ts";

const MARK: Readonly<Record<string, string>> = { done: "✓", doing: "▸" };
const POLL_MS = 2000;

interface Props {
  readonly project: string;
  readonly id: string;
  // Called when the session changed in a way the list shows.
  readonly onChanged: () => void;
}
// One session: what it works on, where it stands, and the conversation with it.
export function SessionPage({ project, id, onChanged }: Props) {
  const loaded = usePolled(() => readSession(project, id), [project, id], POLL_MS);
  const action = useAction();
  const session = loaded.data;
  if (!session) return <p class="empty">{loaded.error ?? ""}</p>;
  const state = stateOf(session);
  const changed = () => {
    loaded.reload();
    onChanged();
  };
  const done = session.steps.filter((step) => step.state === "done").length;
  return (
    <article class="detail session-page">
      <Link href="/sessions" class="back">
        <ChevronLeft size={16} aria-hidden="true" />
        Sessions
      </Link>
      <header class="session-head">
        <div class="detail-head">
          <span class="kind" data-tone={state.tone}>
            <state.icon size={14} aria-hidden="true" />
            {session.ended ? "Ended" : state.title}
          </span>
          <ProjectTag project={session.project} />
        </div>
        <h2 class="question">{nameOf(session)}</h2>
        <p class="meta">
          {agentName(session.agent)}
          {session.machine && ` on ${session.machine}`} · started <Age at={session.started} ago />
          {session.task && (
            <>
              {" · "}
              <Ref project={project} id={session.task.id} title={session.task.title} />
              {session.task.step && ` · ${session.task.step} step`}
            </>
          )}
          {!session.task && " · belongs to the project and no task"}
        </p>
      </header>
      {session.steps.length > 0 && (
        <Fold name="steps" open class="session-steps">
          <summary>
            Its steps · {done} of {session.steps.length} done
          </summary>
          <ol class="run-steps">
            {session.steps.map((step) => (
              <li key={step.text} data-state={step.state}>
                <span aria-hidden="true">{MARK[step.state] ?? "·"}</span> {step.text}
              </li>
            ))}
          </ol>
        </Fold>
      )}
      <Conversation
        project={project}
        agent={agentName(session.agent)}
        messages={session.messages}
      />
      {session.ended ? (
        <div class="session-end">
          <p>
            Ended <Age at={session.ended.at} ago />. {session.ended.why}
          </p>
          <Link href={launchPath(project, session.task?.id)} class="btn btn-plain">
            {session.task ? "Start another session on this task" : "Start another chat"}
          </Link>
        </div>
      ) : (
        <>
          <p class="status-line" data-tone={state.tone} role="status">
            <state.icon size={13} aria-hidden="true" />
            {session.status}
            <Button
              variant="quiet"
              disabled={action.pending}
              onClick={() =>
                void action.run(async () => {
                  await stopSession(project, id);
                  changed();
                })
              }
            >
              Stop the session
            </Button>
          </p>
          <Composer session={session} onSent={changed} />
        </>
      )}
      {action.error && <p class="error">{action.error}</p>}
    </article>
  );
}
