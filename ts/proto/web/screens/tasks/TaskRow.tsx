import { Link } from "wouter-preact";
import type { Position, Task } from "../../api/tasks.ts";
import { taskPath } from "./paths.ts";

interface Props {
  readonly project: string;
  readonly task: Task;
  readonly position: Position | undefined;
}
// One task in a list: its step, title, and who it is assigned to.
export function TaskRow({ project, task, position }: Props) {
  return (
    <Link href={taskPath(project, task.id)} class="task-row" data-kind={task.kind}>
      <span class="step-chip" data-done={task.state === "done" ? "" : undefined}>
        {position?.step ?? task.state}
      </span>
      <span class="task-title">{task.title}</span>
      <span class="meta">
        {task.kind} · {task.assignee ?? "not assigned"} · <code>{task.id}</code>
      </span>
    </Link>
  );
}
