import { useEffect, useMemo, useState } from "preact/hooks";
import { Link } from "wouter-preact";
import type { BuildView } from "../../../shared/build.ts";
import { planningOf, planOn, stepsOf } from "../../../shared/plans.ts";
import { readBuild } from "../../api/buildPage.ts";
import { readChat } from "../../api/chat.ts";
import { Age } from "../../parts/Age.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PageWithChat } from "../../parts/PageWithChat.tsx";
import { boardPath } from "../../parts/taskPaths.ts";
import { usePolled } from "../../parts/useLoad.ts";
import { labelOf } from "../../state/marks.ts";
import { BuilderChat, BuilderState } from "./BuilderChat.tsx";
import { BuildSections } from "./BuildSections.tsx";
import { BUILD_WORDS, took } from "./words.ts";

const EVERY_MS = 2000;
interface Props {
  readonly project: string;
  readonly step: string;
  readonly run: string;
}

function Head({ project, view }: { readonly project: string; readonly view: BuildView }) {
  const duration = took(view.began, view.ended);
  return (
    <>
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
          {view.judging !== null && ` · judging was ${Math.round(view.judging * 100)}% of the cost`}
        </p>
      </header>
    </>
  );
}

// One build of a step, with the chat to its builders as a column beside it. While the builder
// runs the page follows it.
export function BuildScreen({ project, step, run }: Props) {
  const [ended, setEnded] = useState(false);
  const loaded = usePolled(
    () => readBuild(project, run),
    [project, run],
    EVERY_MS,
    !ended,
    "The build did not load",
  );
  const chat = usePolled(() => readChat(project), [project], EVERY_MS, true);
  const view = loaded.data;
  useEffect(() => {
    setEnded(view !== null && view.outcome !== "running");
  }, [view?.outcome]);
  const events = chat.data?.project === project ? chat.data.events : null;
  const plans = useMemo(() => (events ? planningOf(events).plans : []), [events]);
  if (loaded.error && !view) return <Failure of={loaded} page />;
  if (!view || (!events && !chat.error)) return null;
  const current = stepsOf(plans).get(step);
  const plan = current ? planOn(plans, current.under) : undefined;
  const changed = () => {
    loaded.reload();
    chat.reload();
  };
  const page = (
    <article class="screen build-page">
      <Head project={project} view={view} />
      <BuildSections
        project={project}
        view={view}
        plan={plan ?? null}
        plans={plans}
        step={current}
        onChanged={changed}
      />
    </article>
  );
  return (
    <Memory at={`build/${step}/${run}`}>
      {current ? (
        <PageWithChat
          title="Builder chat"
          state={<BuilderState view={view} />}
          chat={<BuilderChat project={project} step={current} view={view} onChanged={changed} />}
        >
          {page}
        </PageWithChat>
      ) : (
        page
      )}
    </Memory>
  );
}
