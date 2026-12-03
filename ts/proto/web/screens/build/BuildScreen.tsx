import { useEffect, useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { readBuild } from "../../api/buildPage.ts";
import { Age } from "../../parts/Age.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { Changes } from "./Changes.tsx";
import { CheckLine } from "./CheckLine.tsx";
import { HowItWent } from "./HowItWent.tsx";
import { ResultCard } from "./ResultCard.tsx";
import { WaitBox } from "./WaitBox.tsx";
import { BUILD_WORDS, took } from "./words.ts";

const EVERY_MS = 2000;
interface Props {
  readonly project: string;
  readonly step: string;
  readonly run: string;
}

// One build of a step: what waits for the author or what the builder does, the result, the
// checks at the end, the changes, and how it went. While the builder runs it follows it.
export function BuildScreen({ project, step, run }: Props) {
  const [ended, setEnded] = useState(false);
  const loaded = usePolled(
    () => readBuild(project, run),
    [project, run],
    EVERY_MS,
    !ended,
    "The build did not load",
  );
  const view = loaded.data;
  useEffect(() => {
    setEnded(view !== null && view.outcome !== "running");
  }, [view?.outcome]);
  if (loaded.error && !view) return <Failure of={loaded} page />;
  if (!view) return null;
  const running = view.outcome === "running";
  const how = <HowItWent view={view} open={running} />;
  const duration = took(view.began, view.ended);
  return (
    <article class="screen build-page">
      <Memory at={`build/${step}/${run}`}>
        <nav class="crumbs" aria-label="Where this build is">
          <Link href={boardPath(project)}>{labelOf(project)}</Link>
          {view.step.plan && ` › ${view.step.plan}`}
          {` › ${view.step.name}`}
        </nav>
        <header class="build-head">
          <h1>{BUILD_WORDS[view.outcome]}</h1>
          <p class="meta">
            {view.model && `Built by ${view.model}`}
            {view.branch && ` · on ${view.branch}`}
            {" · started "}
            <Age at={view.began} ago />
            {duration && ` · took ${duration}`}
            {view.judging !== null &&
              ` · judging was ${Math.round(view.judging * 100)}% of the cost`}
          </p>
        </header>
        <WaitBox project={project} view={view} onChanged={loaded.reload} />
        {running && how}
        <ResultCard project={project} view={view} onChanged={loaded.reload} />
        {view.checks.length > 0 && (
          <section class="build-section">
            <h2>The checks at the end</h2>
            <ul class="build-checks">
              {view.checks.map((check) => (
                <CheckLine key={check.check} check={check} />
              ))}
            </ul>
          </section>
        )}
        <Changes view={view} />
        {!running && how}
      </Memory>
    </article>
  );
}
