import type { ComponentChildren } from "preact";
import { type Session, sessionsOf } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { usePolled } from "../../parts/useLoad.ts";
import { SessionPanel } from "./SessionPanel.tsx";
import { StartSession } from "./StartSession.tsx";
import { agentName } from "./states.ts";

const POLL_MS = 2000;

interface Props {
  readonly project: string;
  // The task the sessions work on, or null for the project's chats.
  readonly task: Session["task"];
  // Called when a session started, ended, or was written to.
  readonly onChanged?: () => void;
  // What follows the sessions, given the IDs of those shown here.
  readonly after?: (shown: ReadonlySet<string>) => ComponentChildren;
}
// The sessions of one task, or the chats of one project: the live ones with their conversations,
// a way to start another, and the ended ones folded.
export function SessionList({ project, task, onChanged, after }: Props) {
  const loaded = usePolled(
    () => sessionsOf(project, task?.id ?? null),
    [project, task?.id],
    POLL_MS,
    true,
    "The sessions did not load",
  );
  const all = loaded.data ?? [];
  const live = all.filter((session) => session.ended === null);
  const changed = () => {
    loaded.reload();
    onChanged?.();
  };
  return (
    <div class="session-list">
      <Failure of={loaded} />
      {live.map((session) => (
        <Memory key={session.id} at={`session/${session.id}`}>
          <SessionPanel session={session} onChanged={changed} />
        </Memory>
      ))}
      <Memory at="start">
        {live.length === 0 && !task ? (
          <StartSession project={project} task={task} onOpened={changed} />
        ) : (
          <Fold name="form" class="start-fold">
            <summary>{live.length > 0 ? "Start another session" : "Start a session"}</summary>
            <StartSession project={project} task={task} onOpened={changed} />
          </Fold>
        )}
      </Memory>
      {all
        .filter((session) => session.ended !== null)
        .map((session) => (
          <Memory key={session.id} at={`session/${session.id}`}>
            <Fold name="ended" class="ended-session">
              <summary>
                {agentName(session.agent)} · ended{" "}
                {session.ended && <Age at={session.ended.at} ago />} ·{" "}
                {count(session.messages.length, "message")}
              </summary>
              <SessionPanel session={session} onChanged={changed} />
            </Fold>
          </Memory>
        ))}
      {loaded.data && after?.(new Set(all.map((session) => session.id)))}
    </div>
  );
}
