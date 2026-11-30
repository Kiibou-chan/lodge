import { Redirect, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { listTasks, readPositions } from "../../api/tasks.ts";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { TaskPage } from "../tasks/TaskPage.tsx";
import { TaskRow } from "../tasks/TaskRow.tsx";

interface Props {
  readonly project: string | undefined;
  readonly task: string | undefined;
}
// A project's tasks, each plan with its child tasks under it, or the page of one task.
export function BoardScreen({ project, task }: Props) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const name = project ?? "";
  const loaded = useLoad(async () => {
    const groups = name ? await listTasks(name) : [];
    return { groups, positions: await readPositions(name, groups) };
  }, [name]);
  const scope = useScope();
  const first = useLastProject("board", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={boardPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={boardPath(first)} /> : null;
  if (task !== undefined)
    return (
      <Memory key={task} at={`task/${project}/${task}`}>
        <TaskPage project={project} id={task} />
      </Memory>
    );
  const groups = loaded.data?.groups ?? [];
  return (
    <section class="screen board">
      <header class="screen-head">
        <h1>Board</h1>
      </header>
      <div class="board-tools">
        {!scope && (
          <ProjectChips
            projects={projects.data ?? []}
            current={project}
            onChoose={(each) => navigate(boardPath(each))}
          />
        )}
      </div>
      {loaded.data && groups.length === 0 && <p class="empty">No tasks yet.</p>}
      <div class="task-groups">
        {groups.map((group) => (
          <div key={group.task.id} class="task-group">
            <TaskRow
              project={project}
              task={group.task}
              position={loaded.data?.positions.get(group.task.id)}
            />
            <div class="task-rows nested">
              {group.children.map((child) => (
                <TaskRow
                  key={child.id}
                  project={project}
                  task={child}
                  position={loaded.data?.positions.get(child.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
