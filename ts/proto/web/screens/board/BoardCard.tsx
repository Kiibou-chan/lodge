import { Link } from "wouter-preact";
import type { TaskGroup } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { taskPath } from "../../parts/taskPaths.ts";
import { items } from "../../state/waiting.ts";
import { CardMarks } from "./CardMarks.tsx";
import { columnOf, DONE, type Views } from "./columns.ts";
import { isQuiet, marksOf } from "./marks.ts";

interface Props {
  readonly project: string;
  readonly group: TaskGroup;
  readonly views: Views;
}
// A plan's child tasks inside its card: the open ones with their steps, the done ones as a count.
function ChildRows({ project, group, views }: Props) {
  const open = group.children.filter((child) => columnOf(child, views) !== DONE);
  const done = group.children.length - open.length;
  if (group.children.length === 0) return null;
  return (
    <div class="card-children">
      <p class="meta">
        {done} of {group.children.length} child tasks done
      </p>
      <ul>
        {open.map((child) => {
          const marks = marksOf(project, views.get(child.id), items.value);
          return (
            <li key={child.id}>
              <Link href={taskPath(project, child.id)} class="card-child">
                <span class="step-chip">{columnOf(child, views)}</span>
                <span>{child.title}</span>
              </Link>
              {!isQuiet(marks) && <CardMarks marks={marks} />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
// One plan, or one task with no plan, on the board.
export function BoardCard({ project, group, views }: Props) {
  const { task } = group;
  const marks = marksOf(project, views.get(task.id), items.value);
  const since = views.get(task.id)?.workflow?.position.since;
  return (
    <article class="board-card" data-kind={task.kind} data-waits={marks.waits > 0 ? "" : undefined}>
      <Link href={taskPath(project, task.id)} class="card-title">
        {task.title}
      </Link>
      <p class="meta">
        {task.kind} · {task.assignee ?? "not assigned"}
        {since && task.state !== "done" && (
          <>
            {" · "}
            <Age at={since} /> at this step
          </>
        )}
      </p>
      <CardMarks marks={marks} />
      <ChildRows project={project} group={group} views={views} />
    </article>
  );
}
