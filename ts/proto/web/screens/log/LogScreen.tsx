import { Redirect, useLocation } from "wouter-preact";
import { readLog } from "../../api/log.ts";
import { listProjects } from "../../api/records.ts";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { ProjectChips } from "../../parts/ProjectChips.tsx";
import { logPath } from "../../parts/taskPaths.ts";
import { useLastProject } from "../../parts/useLastProject.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { useScope } from "../../state/scope.ts";
import { LogRow } from "./LogRow.tsx";

function Entries({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readLog(project), [project], "The log did not load");
  if (loaded.error) return <Failure of={loaded} page />;
  if (!loaded.data) return null;
  if (loaded.data.length === 0)
    return (
      <p class="empty">
        Changes to the roadmap, records, and answers to proposals are listed here once there are
        any.
      </p>
    );
  return (
    <ol class="project-log">
      {loaded.data.map((entry) => (
        <LogRow key={entry.id} project={project} entry={entry} onChanged={loaded.reload} />
      ))}
    </ol>
  );
}

// Everything done to a project, newest first, each entry with its undo.
export function LogScreen({ project }: { readonly project: string | undefined }) {
  const [, navigate] = useLocation();
  const projects = useLoad(listProjects, []);
  const scope = useScope();
  const first = useLastProject("log", project) ?? projects.data?.[0];
  if (scope && project !== scope) return <Redirect to={logPath(scope)} />;
  if (project === undefined) return first ? <Redirect to={logPath(first)} /> : null;
  return (
    <section class="screen log-screen">
      <header class="screen-head">
        <h1>Log</h1>
      </header>
      {!scope && (
        <div class="board-tools">
          <ProjectChips
            projects={projects.data ?? []}
            current={project}
            onChoose={(each) => navigate(logPath(each))}
          />
        </div>
      )}
      <Memory key={project} at={`log/${project}`}>
        <Entries project={project} />
      </Memory>
    </section>
  );
}
