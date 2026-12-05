import { useState } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import { startProject, stopProject, type Tried, tryResult } from "../../api/buildPage.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { useAction } from "../../parts/useAction.ts";
import { ShowsStep } from "./ShowsStep.tsx";
import { reportBody } from "./words.ts";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  readonly onChanged: () => void;
}

// The result's command, or its tests, as a button: lodge runs it here and shows what it wrote.
function RunHere({
  project,
  run,
  command,
}: {
  readonly project: string;
  readonly run: string;
  // The command the result names; null for the project's tests.
  readonly command: string | null;
}) {
  const action = useAction("lodge did not run it");
  const [tried, setTried] = useState<Tried | null>(null);
  return (
    <div class="build-try">
      <Button
        disabled={action.pending}
        onClick={() => void action.run(async () => setTried(await tryResult(project, run)))}
      >
        {action.pending ? "Running " : command === null ? "Run the tests" : "Run "}
        {command !== null && <code>{command}</code>}
      </Button>
      <Failure of={action} />
      {tried && (
        <>
          <p class="meta">
            <code>{tried.command}</code>{" "}
            {tried.timedOut
              ? "ran longer than two minutes and was stopped"
              : tried.code === 0
                ? "passed"
                : `ended with code ${tried.code}`}
          </p>
          <pre class="build-output">{tried.output || "(no output)"}</pre>
        </>
      )}
    </div>
  );
}

// lodge starts the project with the command a builder named, and stops it again.
function StartHere({ project, view, onChanged }: Props) {
  const action = useAction("The project was not started or stopped");
  const { starts, running } = view;
  if (!starts) return <p class="meta">No builder has said how this project starts.</p>;
  if (!running)
    return (
      <div class="build-try">
        <Button
          disabled={action.pending}
          onClick={() =>
            void action.run(() => startProject(project, view.run, starts).then(onChanged))
          }
        >
          Start it
        </Button>
        <span class="meta">
          With <code>{starts.command}</code>
        </span>
        <Failure of={action} />
      </div>
    );
  return (
    <div class="build-try">
      {running.ended ? (
        <p class="meta">The project ended by itself.</p>
      ) : (
        <p>
          Running at{" "}
          <a href={running.address} target="_blank" rel="noreferrer">
            {running.address}
          </a>
        </p>
      )}
      <Button
        disabled={action.pending}
        onClick={() => void action.run(() => stopProject(project).then(onChanged))}
      >
        {running.ended ? "Clear it" : "Stop it"}
      </Button>
      <Failure of={action} />
      {running.output !== "" && <pre class="build-output">{running.output}</pre>}
    </div>
  );
}

// What exists now and how to see it, and what nobody ran; the builder's last message where it
// gave no result.
export function ResultCard({ project, view, onChanged }: Props) {
  const { result } = view;
  if (!result)
    return view.report && view.outcome !== "asks" ? (
      <section class="build-section build-read">
        <h2>The builder's report</h2>
        <Markdown text={reportBody(view.report)} />
      </section>
    ) : null;
  const { shows } = result;
  return (
    <section class="build-section build-read">
      <h2>What exists now</h2>
      <Markdown text={result.text} />
      {shows.kind === "look" ? (
        <>
          {shows.steps && shows.steps.length > 0 && (
            <ol class="build-steps">
              {shows.steps.map((step) => (
                <li key={step}>
                  <ShowsStep
                    project={project}
                    step={step}
                    files={new Set(view.changes.map((change) => change.path))}
                  />
                </li>
              ))}
            </ol>
          )}
          <StartHere project={project} view={view} onChanged={onChanged} />
        </>
      ) : (
        <RunHere
          project={project}
          run={view.run}
          command={shows.kind === "command" ? (shows.command ?? null) : null}
        />
      )}
      {result.unchecked.length > 0 && (
        <>
          <h3>Not run or checked by anyone</h3>
          <ul class="build-list">
            {result.unchecked.map((each) => (
              <li key={each}>{each}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
