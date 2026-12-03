import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { readLanes } from "../../api/drawings.ts";
import { useWidth } from "../../parts/drawing/useWidth.ts";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { projectPath } from "../../state/scope.ts";
import { StepCommits } from "../takeback/StepChanges.tsx";
import { LanesDrawing } from "./LanesDrawing.tsx";
import { LanesList, unmergedWords } from "./LanesList.tsx";
import { lanesLaid } from "./layout.ts";

export const lanesPath = (project: string) => projectPath("board", project, "/git");

function Legend() {
  return (
    <p class="meta lanes-legend">
      <span class="key-dot" aria-hidden="true" /> a step's commit ·{" "}
      <span class="key-kept" aria-hidden="true" /> a kept run ·{" "}
      <span class="key-stopped" aria-hidden="true" /> a merge that stopped
    </p>
  );
}

// A project's building as git keeps it: the main line, a lane for each part, and what is not merged.
export function LanesScreen({ project }: { readonly project: string }) {
  const loaded = useLoad(() => readLanes(project), [project], "The branches did not load");
  const { ref, width } = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<{ id: string; step: string; kept: boolean } | null>(null);
  const lanes = loaded.data;
  const pick = (id: string, step: string, kept = false) =>
    setPicked(picked?.id === id ? null : { id, step, kept });
  return (
    <div class="drawing-page lanes-page">
      <header class="screen-head">
        <h1>Branches and merges</h1>
        <Link href={boardPath(project)}>Overview</Link>
      </header>
      <Failure of={loaded} />
      {lanes && lanes.lanes.length === 0 && (
        <p class="empty">
          Each part gets a branch here once its first step is built.{" "}
          <Link href={boardPath(project)}>Start building in Overview</Link>
        </p>
      )}
      {lanes && lanes.lanes.length > 0 && (
        <>
          <p>{unmergedWords(lanes)}</p>
          <Legend />
        </>
      )}
      <div class="lanes-body">
        <div ref={ref} class="drawing-frame">
          {lanes && lanes.lanes.length > 0 && (
            <LanesDrawing
              laid={lanesLaid(lanes)}
              room={width}
              picked={picked?.id ?? null}
              onPick={(dot) => (dot ? pick(dot.id, dot.step, dot.kept) : setPicked(null))}
            />
          )}
          {picked && (
            <section class="lanes-changes" aria-live="polite">
              <h2 class="label">What the step changed</h2>
              {picked.kept ? (
                <p class="meta">A kept run's changes show once it is brought back.</p>
              ) : (
                <StepCommits project={project} step={picked.step} />
              )}
            </section>
          )}
        </div>
        {lanes && lanes.lanes.length > 0 && (
          <LanesList
            project={project}
            lanes={lanes}
            picked={picked?.id ?? null}
            onPick={pick}
            onChanged={loaded.reload}
          />
        )}
      </div>
    </div>
  );
}
