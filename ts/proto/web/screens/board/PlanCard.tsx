import { Link } from "wouter-preact";
import type { Task, TaskGroup } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { StepBar } from "../../parts/RunSteps.tsx";
import { sentence } from "../../parts/sentence.ts";
import { taskPath } from "../../parts/taskPaths.ts";
import { items } from "../../state/waiting.ts";
import { CardMarks } from "./CardMarks.tsx";
import { marksOf } from "./marks.ts";
import { DONE, stepOf, type Views } from "./steps.ts";

interface Props {
  readonly project: string;
  readonly group: TaskGroup;
  readonly views: Views;
  // Stands for the plan's own title where the place around the card names the plan already.
  readonly title?: string;
}
interface LineProps {
  readonly project: string;
  readonly task: Task;
  readonly views: Views;
  // Stands in the step's place; the line then shows neither the step nor the task's title.
  readonly title?: string | undefined;
}
// One task: its step, its title, who has it, and what needs a look.
function TaskLine({ project, task, views, title }: LineProps) {
  const since = views.get(task.id)?.workflow?.position.since;
  return (
    <div class="task-line" data-kind={task.kind}>
      {title === undefined && (
        <span class="step-chip" data-done={task.state === "done" ? "" : undefined}>
          {sentence(stepOf(task, views))}
        </span>
      )}
      <Link href={taskPath(project, task.id)} class="card-title">
        {title ?? task.title}
      </Link>
      <span class="meta">
        {task.assignee ?? "Not assigned"}
        {since && task.state !== "done" && (
          <>
            {" · "}
            <Age at={since} /> at this step
          </>
        )}
      </span>
      <CardMarks marks={marksOf(project, views.get(task.id), items.value)} />
    </div>
  );
}
// How far a plan's child tasks are, as a bar of one segment per child.
function Progress({ project, group, views }: Props) {
  const states = group.children.map((child) => ({
    text: child.id,
    state:
      stepOf(child, views) === DONE
        ? "done"
        : marksOf(project, views.get(child.id), items.value).running !== null
          ? "doing"
          : "todo",
  }));
  const count = (state: string) => states.filter((each) => each.state === state).length;
  return (
    <p class="plan-progress meta">
      <StepBar steps={states} />
      {count("done")} of {states.length} done
      {count("doing") > 0 && ` · ${count("doing")} running`}
    </p>
  );
}
// One plan with its child tasks under it, or one task with no plan.
export function PlanCard({ project, group, views, title }: Props) {
  const waits = [group.task, ...group.children].some(
    (task) => marksOf(project, views.get(task.id), items.value).waits > 0,
  );
  return (
    <article class="plan-card" data-waits={waits ? "" : undefined}>
      <TaskLine project={project} task={group.task} views={views} title={title} />
      {group.children.length > 0 && (
        <>
          <Progress project={project} group={group} views={views} />
          <ul class="plan-children">
            {group.children.map((child) => (
              <li key={child.id}>
                <TaskLine project={project} task={child} views={views} />
              </li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
