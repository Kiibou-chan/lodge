import { Plus } from "lucide-preact";
import { Link, useLocation } from "wouter-preact";
import { listSessions } from "../../api/sessions.ts";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { Memory } from "../../parts/Memory.tsx";
import { Split } from "../../parts/Split.tsx";
import { launchPath, sessionPath } from "../../parts/sessionPaths.ts";
import { useListKeys } from "../../parts/useListKeys.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { ALL, useScope } from "../../state/scope.ts";
import { LaunchForm } from "./LaunchForm.tsx";
import { SessionPage } from "./SessionPage.tsx";
import { SessionRow } from "./SessionRow.tsx";
import { grouped } from "./states.ts";

const POLL_MS = 4000;

interface Props {
  // What is open beside the list: a session of a project, or the form that starts one.
  readonly open:
    | { readonly kind: "session"; readonly project: string; readonly id: string }
    | { readonly kind: "new"; readonly project?: string; readonly task?: string }
    | null;
}
// The sessions lodge launched, by what they need, beside the conversation with one of them.
export function SessionsScreen({ open }: Props) {
  const [, navigate] = useLocation();
  const scope = useScope();
  const loaded = usePolled(listSessions, [], POLL_MS);
  const view = useGroups(`sessions/${scope ?? ALL}`);
  const all = (loaded.data ?? []).filter((each) => scope === null || each.project === scope);
  const openId = open?.kind === "session" ? open.id : null;
  const groups = grouped(all).map(({ state, sessions }) => ({
    state,
    sessions,
    rows: view.folded(state.id, state.folded)
      ? []
      : view.shortened(state.id, sessions, (each) => each.id === openId),
  }));
  const shown = groups.flatMap(({ rows }) => rows);
  useListKeys(
    (by) => {
      const at = shown.findIndex((each) => each.id === openId);
      const next = shown[at === -1 ? 0 : Math.min(shown.length - 1, Math.max(0, at + by))];
      if (next) navigate(sessionPath(next.project, next.id));
    },
    () => navigate("/sessions"),
  );
  const live = all.filter((each) => !each.ended).length;
  return (
    <Split
      name="sessions"
      open={open !== null}
      list={
        <>
          <header class="screen-head">
            <h1>Sessions</h1>
            <span class="total">{live} running</span>
            <Link href={launchPath(scope ?? undefined)} class="btn btn-plain new-session">
              <Plus size={14} aria-hidden="true" />
              New session
            </Link>
          </header>
          {loaded.error && <p class="error">{loaded.error}</p>}
          {loaded.data && all.length === 0 && <p class="empty">No session has run here.</p>}
          {groups.map(({ state, sessions, rows }) => (
            <ListGroup
              key={state.id}
              title={state.title}
              icon={state.icon}
              tone={state.tone}
              facts={sessions.length}
              folded={view.folded(state.id, state.folded)}
              onFold={() => view.toggleFold(state.id, state.folded)}
              rest={view.rest(sessions, rows)}
              onLength={() => view.toggleLength(state.id)}
            >
              <ol class="rows">
                {rows.map((each) => (
                  <SessionRow key={each.id} session={each} active={each.id === openId} />
                ))}
              </ol>
            </ListGroup>
          ))}
        </>
      }
      detail={
        open === null ? (
          <p class="empty">Choose a session, or press J.</p>
        ) : open.kind === "new" ? (
          <Memory at="launch">
            <LaunchForm project={open.project} task={open.task} onOpened={loaded.reload} />
          </Memory>
        ) : (
          <Memory key={open.id} at={`session/${open.id}`}>
            <SessionPage project={open.project} id={open.id} onChanged={loaded.reload} />
          </Memory>
        )
      }
    />
  );
}
