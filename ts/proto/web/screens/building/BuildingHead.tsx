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
import { mergesOf, startShown } from "./headWords.ts";

interface Props {
  readonly project: string;
  readonly building: Building;
  // Where the project is built and whether builders are real here.
  readonly progress: Progress | null;
  // Whether the coordinator's turn runs.
  readonly working: boolean;
  readonly without: boolean;
  // Whether the coordinator has had a turn in the build chat.
  readonly begun: boolean;
  // One for each thing she does to the build, so that an error stands for what failed.
  readonly acts: Readonly<Record<"start" | "stop" | "without", Action>>;
  readonly onStart: () => void;
  readonly onStop: () => void;
  readonly onWithout: (on: boolean) => void;
}
// The head of a build page: where it is, how far the build is, and the three things she does to
// the build as a whole: start it, stop it, and let it run without her.
export function BuildingHead(props: Props) {
  const { project, building, progress, working, without, acts } = props;
  const pending = acts.start.pending || acts.stop.pending || acts.without.pending;
  const chip = buildChip(building);
  const running = progress?.runs.length ?? 0;
  const live = progress?.live === true;
  return (
    <header class="plan-page-head">
      <nav class="crumbs" aria-label="Where you are">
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
            {NOT_LIVE} The steps show here, and the coordinator does not run either.
          </span>
        ) : progress?.folder === null ? (
          <NoFolder project={project} />
        ) : (
          <>
            {startShown(building.stage, props.begun) && (
              <Button
                variant="primary"
                disabled={pending || working || building.shapeOpen}
                onClick={props.onStart}
              >
                Start building
              </Button>
            )}
            {(working || running > 0) && (
              <Button disabled={pending} onClick={props.onStop}>
                Stop building
              </Button>
            )}
          </>
        )}
        <div class="without-switch">
          <label class="without-line">
            <input
              type="checkbox"
              checked={without}
              disabled={pending}
              onChange={(event) => props.onWithout(event.currentTarget.checked)}
            />
            <span class="label">Build without me</span>
          </label>
          <span class="meta">
            The coordinator answers the builders and accepts the steps itself. It records each
            answer as its own decision for you to confirm later.
          </span>
        </div>
        <Failure of={acts.start} />
        <Failure of={acts.stop} />
        <Failure of={acts.without} />
      </div>
      {progress &&
        mergesOf(progress.merges, building).map((merge) => (
          <p key={merge.part} class="meta" role="status" data-tone="question">
            The part was not merged: {merge.text}{" "}
            <Link href={planPagePath(project, building.of)}>Open the plan</Link> to try the merge
            again.
          </p>
        ))}
      {live && building.shapeOpen && (
        <p class="meta">
          The build cannot start until the shape of the code is finished.{" "}
          <Link href={planPagePath(project, building.of)}>Open the plan</Link>.
        </p>
      )}
    </header>
  );
}
