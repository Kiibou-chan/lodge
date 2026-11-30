import { Link } from "wouter-preact";
import type { SessionSummary } from "../../api/sessions.ts";
import { Age } from "../../parts/Age.tsx";
import { ProjectTag } from "../../parts/mark/ProjectTag.tsx";
import { sessionPath } from "../../parts/sessionPaths.ts";
import { agentName, nameOf, stateOf } from "./states.ts";

interface Props {
  readonly session: SessionSummary;
  readonly active: boolean;
}
export function SessionRow({ session, active }: Props) {
  const state = stateOf(session);
  return (
    <li>
      <Link
        href={sessionPath(session.project, session.id)}
        class={`row waiting-row${active ? " active" : ""}`}
        data-tone={state.tone}
        aria-current={active ? "true" : undefined}
      >
        <span class="row-head">
          <state.icon size={14} aria-hidden="true" />
          <span class="row-line">{nameOf(session)}</span>
          <Age at={session.ended?.at ?? session.started} />
        </span>
        <span class="row-meta">
          {session.ended ? session.ended.why : session.status}
          {" · "}
          {agentName(session.agent)}
          {session.task && ` · ${session.task.step}`}
          <ProjectTag project={session.project} />
        </span>
      </Link>
    </li>
  );
}
