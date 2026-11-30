import type { Session as Run, TaskView } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { RunSteps } from "../../parts/RunSteps.tsx";
import { SessionList } from "../sessions/SessionList.tsx";
import { agentName } from "../sessions/states.ts";

// A session the server knows only by its reports: its status and steps, and no conversation.
function ReportedRun({ run }: { readonly run: Run }) {
  const live = run.ended === null;
  return (
    <li class="card">
      <span class="meta">
        <span class="kind" data-tone={live ? "go" : undefined}>
          {live ? "Working" : "Ended"}
        </span>{" "}
        · {agentName(run.agent)}
        {run.stamp && ` · ${run.stamp.step}`} · <Age at={run.ended?.at ?? run.started} />
      </span>
      {run.status && <p>{run.status}</p>}
      {run.steps.length > 0 && <RunSteps steps={run.steps} />}
    </li>
  );
}
interface Props {
  readonly project: string;
  readonly view: TaskView;
  readonly onChanged: () => void;
}
// The sessions on a task: those lodge launched, each with its conversation, and below them the
// ones that only reported to it.
export function TaskSessions({ project, view, onChanged }: Props) {
  const { task, workflow } = view;
  const reported = [...view.sessions].reverse();
  return (
    <section class="task-sessions">
      <h3>Sessions</h3>
      <SessionList
        project={project}
        task={{ id: task.id, title: task.title, step: workflow?.position.step ?? "" }}
        onChanged={onChanged}
        after={(shown) => {
          const others = reported.filter((run) => !shown.has(run.id));
          return (
            others.length > 0 && (
              <ul class="cards">
                {others.map((run) => (
                  <ReportedRun key={run.id} run={run} />
                ))}
              </ul>
            )
          );
        }}
      />
    </section>
  );
}
