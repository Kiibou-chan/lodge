import { Redirect, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { listTasks, readSteps, readViews } from "../../api/tasks.ts";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { TaskPage } from "../tasks/TaskPage.tsx";
import { BoardCard } from "./BoardCard.tsx";
import { columnsOf, DONE, placed } from "./columns.ts";

async function readBoard(project: string) {
  const [groups, plan, task] = await Promise.all([
    listTasks(project),
    readSteps(project, "plan"),
    readSteps(project, "task"),
  ]);
  const views = await readViews(project, groups);
  const columns = columnsOf(plan, task);
  return { groups, views, columns, cards: placed(columns, groups, views) };
}

// The steps in order with how many cards stand at each; a step with cards jumps to its row.
function StepCounts({ counts }: { readonly counts: readonly (readonly [string, number])[] }) {
  return (
    <ol class="step-track board-track" aria-label="Cards per step">
      {counts.map(([step, count]) => (
        <li key={step} data-state={count > 0 ? "passed" : "ahead"}>
          {count > 0 ? (
            <a href={`#step-${step}`}>
              {step} <strong>{count}</strong>
            </a>
          ) : (
            step
          )}
        </li>
      ))}
    </ol>
  );
}

function Steps({ project }: { readonly project: string }) {
  const board = useLoad(() => readBoard(project), [project]);
  const groups = useGroups(`board/${project}`);
  if (board.error) return <p class="empty error">{board.error}</p>;
  if (!board.data) return null;
  const { columns, cards, views } = board.data;
  if (board.data.groups.length === 0) return <p class="empty">No tasks yet.</p>;
  const rows = columns.map((step) => [step, cards.get(step) ?? []] as const);
  return (
    <div class="board-steps">
      <StepCounts counts={rows.map(([step, here]) => [step, here.length])} />
      {rows
        .filter(([, here]) => here.length > 0)
        .map(([step, here]) => (
          <div key={step} id={`step-${step}`}>
            <ListGroup
              title={step}
              facts={here.length}
              folded={groups.folded(step, step === DONE)}
              onFold={() => groups.toggleFold(step, step === DONE)}
            >
              <div class="step-cards">
                {here.map((group) => (
                  <BoardCard key={group.task.id} project={project} group={group} views={views} />
                ))}
              </div>
            </ListGroup>
          </div>
        ))}
    </div>
  );
}

interface Props {
  readonly project: string | undefined;
  readonly task: string | undefined;
}
// A project's tasks in one row per step, or the page of one task.
export function BoardScreen({ project, task }: Props) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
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
  return (
    <section class="screen board">
      <header class="screen-head">
        <h1>Board</h1>
      </header>
      {!scope && (
        <div class="board-tools">
          <ProjectChips
            projects={projects.data ?? []}
            current={project}
            onChoose={(each) => navigate(boardPath(each))}
          />
        </div>
      )}
      <Steps key={project} project={project} />
    </section>
  );
}
