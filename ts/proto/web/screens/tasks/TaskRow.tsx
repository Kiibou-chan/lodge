import { Link } from "wouter-preact";
import type { Task } from "../../api/tasks.ts";
import { sentence } from "../../parts/sentence.ts";
import { taskPath } from "../../parts/taskPaths.ts";

interface Props {
  readonly project: string;
  readonly task: Task;
  // The step the task is at; absent in a project that follows no workflow.
  readonly step: string | undefined;
}
// One task in a list: its step, title, and who it is assigned to.
export function TaskRow({ project, task, step }: Props) {
  return (
    <Link href={taskPath(project, task.id)} class="task-row" data-kind={task.kind}>
      <span class="step-chip" data-done={task.state === "done" ? "" : undefined}>
        {sentence(step ?? task.state)}
      </span>
      <span class="task-title">{task.title}</span>
      <span class="meta">
        {sentence(task.kind)} · {task.assignee ?? "Not assigned"}
      </span>
    </Link>
  );
}
