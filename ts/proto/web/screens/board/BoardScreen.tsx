import { Link, Redirect, useLocation } from "wouter-preact";
import { readChat } from "../../api/chat.ts";
import { listProjects } from "../../api/records.ts";
import { listTasks, readSteps, readViews } from "../../api/tasks.ts";
import { Failure } from "../../parts/Failure.tsx";
import { ListGroup } from "../../parts/group/ListGroup.tsx";
import { useGroups } from "../../parts/group/useGroups.ts";
import { Memory, useRemembered } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { sentence } from "../../parts/sentence.ts";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { items } from "../../state/waiting.ts";
import { viewOf } from "../chat/view.ts";
import { lanesPath } from "../gitlanes/LanesScreen.tsx";
import { Roadmap } from "../roadmap/Roadmap.tsx";
import { runsPath } from "../runs/paths.ts";
import { TaskPage } from "../tasks/TaskPage.tsx";
import { byAttention } from "./attention.ts";
import { ChatCard } from "./ChatCard.tsx";
import { PlanCard } from "./PlanCard.tsx";
import { stepOf, stepsOf } from "./steps.ts";

async function readOverview(project: string) {
  const [groups, plan, task, chat] = await Promise.all([
    listTasks(project),
    readSteps(project, "plan"),
    readSteps(project, "task"),
    readChat(project),
  ]);
  return {
    groups,
    views: await readViews(project, groups),
    steps: stepsOf(plan, task),
    chat: viewOf(chat),
  };
}

// The two ways the overview orders a project's work.
const MODES = [
  { id: "parts", title: "Roadmap" },
  { id: "attention", title: "By attention" },
] as const;
type Mode = (typeof MODES)[number]["id"];

interface CountsProps {
  // Every step with how many plans and tasks stand at it.
  readonly counts: readonly (readonly [string, number])[];
  readonly chosen: string | null;
  readonly onChoose: (step: string | null) => void;
}
// The steps in order with their counts; choosing one narrows the page to what stands at it.
function StepFilter({ counts, chosen, onChoose }: CountsProps) {
  return (
    <fieldset class="chips step-filter">
      <legend>Step</legend>
      <button
        type="button"
        class={chosen === null ? "on" : undefined}
        onClick={() => onChoose(null)}
      >
        All
      </button>
      {counts.map(([step, count]) => (
        <button
          key={step}
          type="button"
          class={chosen === step ? "on" : undefined}
          disabled={count === 0}
          onClick={() => onChoose(chosen === step ? null : step)}
        >
          {sentence(step)} {count > 0 && <strong>{count}</strong>}
        </button>
      ))}
    </fieldset>
  );
}

function Overview({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readOverview(project), [project], "The overview did not load");
  const view = useGroups(`overview/${project}`);
  const [step, setStep] = useRemembered<string | null>(`overview/step/${project}`, null);
  const [mode, setMode] = useRemembered<Mode | null>(`overview/mode/${project}`, null);
  if (loaded.error) return <Failure of={loaded} page />;
  if (!loaded.data) return null;
  const { groups, views, steps, chat } = loaded.data;
  // A project with a roadmap opens on it.
  const shownMode = mode ?? (chat.roadmap.parts.length > 0 ? "parts" : "attention");
  const all = groups.flatMap((group) => [group.task, ...group.children]);
  const at = (name: string) => all.filter((task) => stepOf(task, views) === name).length;
  const chosen = step !== null && steps.includes(step) ? step : null;
  const shown = groups.filter(
    (group) =>
      chosen === null ||
      [group.task, ...group.children].some((task) => stepOf(task, views) === chosen),
  );
  return (
    <div class="overview">
      <ChatCard project={project} />
      <fieldset class="segments overview-mode">
        <legend class="label">View</legend>
        {MODES.map((each) => (
          <button
            key={each.id}
            type="button"
            class={shownMode === each.id ? "on" : undefined}
            aria-pressed={shownMode === each.id}
            onClick={() => setMode(each.id)}
          >
            {each.title}
          </button>
        ))}
      </fieldset>
      {shownMode === "parts" ? (
        <Roadmap
          project={project}
          chat={chat}
          groups={groups}
          views={views}
          onChanged={loaded.reload}
        />
      ) : (
        <>
          <StepFilter
            counts={steps.map((name) => [name, at(name)])}
            chosen={chosen}
            onChoose={setStep}
          />
          {byAttention(project, shown, views, items.value).map(({ level, groups: here }) => (
            <ListGroup
              key={level.id}
              title={level.title}
              icon={level.icon}
              tone={level.tone}
              facts={here.length}
              folded={view.folded(level.id, level.folded)}
              onFold={() => view.toggleFold(level.id, level.folded)}
            >
              <div class="plan-cards">
                {here.map((group) => (
                  <PlanCard key={group.task.id} project={project} group={group} views={views} />
                ))}
              </div>
            </ListGroup>
          ))}
        </>
      )}
    </div>
  );
}

interface Props {
  readonly project: string | undefined;
  readonly task: string | undefined;
}
// A project's roadmap of parts, its plans and tasks by how much they need a look, or the page of
// one task.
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
        <h1>Overview</h1>
        <Link href={lanesPath(project)}>Branches and merges</Link>
        <Link href={runsPath(project)}>Cost</Link>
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
      <Overview key={project} project={project} />
    </section>
  );
}
