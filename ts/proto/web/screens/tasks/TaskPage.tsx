import { Link } from "wouter-preact";
import { planningOf } from "../../../shared/plans.ts";
import { readChat } from "../../api/chat.ts";
import { readSteps, readTask, readViews, type TaskView } from "../../api/tasks.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Linked, Ref } from "../../parts/Ref.tsx";
import { sentence } from "../../parts/sentence.ts";
import { Threads } from "../../parts/Threads.tsx";
import { boardPath, taskPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { PlanBoard } from "../plan/PlanBoard.tsx";
import { Artefacts } from "./Artefacts.tsx";
import { FromChat } from "./FromChat.tsx";
import { History } from "./History.tsx";
import { NowPanel } from "./NowPanel.tsx";
import { TaskDecisions } from "./TaskDecisions.tsx";
import { TaskRow } from "./TaskRow.tsx";
import { TaskSessions } from "./TaskSessions.tsx";

interface Props {
  readonly project: string;
  readonly id: string;
}
function Children({ project, view }: { readonly project: string; readonly view: TaskView }) {
  const views = useLoad(
    () => readViews(project, [{ task: view.task, children: view.children }]),
    [project, view.task.id, view.children.length],
  );
  if (view.task.kind !== "plan") return null;
  return (
    <section>
      <h3>Child tasks</h3>
      {view.children.length === 0 ? (
        <p class="meta">The plan has no child tasks yet.</p>
      ) : (
        <div class="task-rows">
          {view.children.map((child) => (
            <TaskRow
              key={child.id}
              project={project}
              task={child}
              step={views.data?.get(child.id)?.workflow?.position.step}
            />
          ))}
        </div>
      )}
    </section>
  );
}
// One task at a glance: where it stands, and the sessions, artefacts, threads, and decisions of it.
export function TaskPage({ project, id }: Props) {
  const loaded = useLoad(() => readTask(project, id), [project, id], "The task did not load");
  const kind = loaded.data?.task.kind;
  const steps = useLoad(
    () => (kind ? readSteps(project, kind) : Promise.resolve([])),
    [project, kind],
  );
  const view = loaded.data;
  // A plan the session worked out for a part, or one step of such a plan, is read from the chat.
  const chat = useLoad(() => readChat(project), [project]);
  const planning = planningOf(chat.data?.events ?? []);
  const plan =
    planning.plans.find((each) => each.task === id) ??
    planning.plans.find((each) => each.steps.some((step) => step.task === id));
  const step = plan?.steps.find((each) => each.task === id);
  if (loaded.error) return <Failure of={loaded} page />;
  if (!view) return null;
  const { task, parent, workflow } = view;
  return (
    <article class="screen task-page">
      <nav class="crumbs" aria-label="Where this task is">
        <Link href={boardPath(project)}>{labelOf(project)}</Link>
        {parent && (
          <>
            {" › "}
            <Link href={taskPath(project, parent.id)}>{parent.title}</Link>
          </>
        )}
      </nav>
      <header class="task-head">
        <h1>{task.title}</h1>
        <p class="meta">
          {sentence(task.kind)} · {sentence(task.state)} · {task.assignee ?? "Not assigned"} ·{" "}
          <Ref project={project} id={task.id} own />
        </p>
        {task.text && (
          <p class="statement">
            <Linked project={project} text={task.text} />
          </p>
        )}
      </header>
      <div class="task-body">
        <div class="task-main">
          {plan ? (
            <PlanBoard
              project={project}
              planning={planning}
              plan={plan}
              onChanged={chat.reload}
              {...(step ? { only: step.id } : {})}
            />
          ) : workflow ? (
            <NowPanel
              project={project}
              view={view}
              workflow={workflow}
              steps={steps.data ?? []}
              onMoved={loaded.reload}
            />
          ) : (
            <p class="meta">This project follows no workflow, so the task has no step.</p>
          )}
          {!plan && <TaskSessions project={project} view={view} onChanged={loaded.reload} />}
          {!plan && <Children project={project} view={view} />}
          <Threads
            project={project}
            about={task.id}
            threads={view.threads}
            onWritten={loaded.reload}
          />
          {workflow && <History moves={workflow.moves} />}
        </div>
        <aside class="task-side">
          <FromChat project={project} task={task.id} />
          <Artefacts project={project} artefacts={view.artefacts} />
          <TaskDecisions project={project} decisions={view.decisions} />
        </aside>
      </div>
    </article>
  );
}
