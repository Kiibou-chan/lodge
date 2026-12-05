import { Link } from "wouter-preact";
import type { Building } from "../../../shared/building.ts";
import type { Building as Progress } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { boardPath, chatPath, planPagePath } from "../../parts/taskPaths.ts";
import type { Action } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";
import { NOT_LIVE, NoFolder } from "../plan/BuildStart.tsx";
import { buildChip } from "./chip.ts";

interface Props {
  readonly project: string;
  readonly building: Building;
  // Where the project is built and whether builders are real here.
  readonly progress: Progress | null;
  // Whether the coordinator's turn runs.
  readonly working: boolean;
  readonly without: boolean;
  readonly action: Action;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onWithout: (on: boolean) => void;
}
// The head of a build page: where it is, how far the build is, and the three things she does to
// the build as a whole: start it, stop it, and let it run without her.
export function BuildingHead(props: Props) {
  const { project, building, progress, working, without, action } = props;
  const chip = buildChip(building);
  const running = progress?.runs.length ?? 0;
  const live = progress?.live === true;
  return (
    <header class="plan-page-head">
      <nav class="crumbs" aria-label="Where this build is">
        <Link href={chatPath(project)}>{labelOf(project)}</Link>
        {" › "}
        <Link href={boardPath(project)}>Roadmap</Link>
        {" › "}
        <Link href={planPagePath(project, building.of)}>{building.name}</Link>
      </nav>
      <div class="plan-page-title">
        <h1>Build of “{building.name}”</h1>
        <span class="chip" data-tone={chip.tone}>
          {chip.text}
        </span>
      </div>
      <div class="plan-build">
        {!live ? (
          <span class="meta">
            {NOT_LIVE} The steps show here, and the coordinator and the builders do not run.
          </span>
        ) : progress?.folder === null ? (
          <NoFolder project={project} />
        ) : (
          <>
            {building.stage !== "built" && (
              <Button
                variant="primary"
                disabled={action.pending || working}
                onClick={props.onStart}
              >
                Start building
              </Button>
            )}
            {(working || running > 0) && (
              <Button disabled={action.pending} onClick={props.onStop}>
                Stop building
              </Button>
            )}
          </>
        )}
        <label class="scope-switch">
          <input
            type="checkbox"
            checked={without}
            disabled={action.pending}
            onChange={(event) => props.onWithout(event.currentTarget.checked)}
          />{" "}
          <span class="label">Build without me</span>
          <span class="meta">
            The coordinator answers the builders and accepts the steps itself, and records each
            answer as its own decision for you to confirm later.
          </span>
        </label>
        <Failure of={action} />
      </div>
    </header>
  );
}
