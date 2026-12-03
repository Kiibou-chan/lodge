import { Link, Redirect, useLocation } from "wouter-preact";
import { listProjects } from "../../api/records.ts";
import { readRuns } from "../../api/runs.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { CompareView } from "./CompareView.tsx";
import { CostView } from "./CostView.tsx";
import { runsPath } from "./paths.ts";

function Costs({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readRuns(project), [project], "The runs did not load");
  if (loaded.error) return <Failure of={loaded} page />;
  if (!loaded.data) return null;
  return <CostView project={project} read={loaded.data} />;
}

interface Props {
  readonly project: string | undefined;
  // The step whose builds stand beside each other; the whole project's cost without one.
  readonly step?: string | undefined;
}
// What a project's runs ran with and cost, and the builds of one step beside each other.
export function RunsScreen({ project, step }: Props) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const scope = useScope();
  const first = useLastProject("runs", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={runsPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={runsPath(first)} /> : null;
  return (
    <section class="screen runs-screen">
      <header class="screen-head">
        <h1>Cost</h1>
        <Link href={boardPath(project)}>Overview</Link>
      </header>
      {!scope && step === undefined && (
        <div class="board-tools">
          <ProjectChips
            projects={projects.data ?? []}
            current={project}
            onChoose={(each) => navigate(runsPath(each))}
          />
        </div>
      )}
      <Memory key={project} at={`runs/${project}`}>
        {step === undefined ? (
          <Costs project={project} />
        ) : (
          <CompareView project={project} step={step} />
        )}
      </Memory>
    </section>
  );
}
