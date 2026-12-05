import { useEffect, useMemo, useState } from "preact/hooks";
import { Link, useLocation } from "wouter-preact";
import type { BuildView } from "../../../shared/build.ts";
import { latestBuild, waitsForLook } from "../../../shared/latestBuild.ts";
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
import { buildActions } from "./buildActions.ts";
import { CommandPermissions } from "./CommandPermissions.tsx";
import { OlderBuild } from "./OlderBuild.tsx";
import { BUILD_WORDS, buildPath, took } from "./words.ts";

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
function BuildRun({ project, step, run }: Props) {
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
    setEnded(view !== null && view.outcome !== "running" && view.waiting.length === 0);
  }, [view?.outcome, view?.waiting.length]);
  const events = chat.data?.project === project ? chat.data.events : null;
  const planning = useMemo(() => (events ? planningOf(events) : null), [events]);
  const plans = planning?.plans ?? [];
  const current = stepsOf(plans).get(step);
  const latest = current ? latestBuild(current) : null;
  // After a send-back from the box, the page moves on to the build it starts.
  const [following, setFollowing] = useState(false);
  const [, navigate] = useLocation();
  useEffect(() => {
    if (following && latest !== null && latest !== run)
      navigate(buildPath(project, step, latest), { replace: true });
  }, [following, latest, run]);
  if (loaded.error && !view) return <Failure of={loaded} page />;
  if (!view || (!events && !chat.error)) return null;
  const plan = current ? planOn(plans, current.under) : undefined;
  const older = latest !== null && latest !== run;
  const actions = buildActions(
    view,
    latest,
    current?.state,
    planning !== null && current !== undefined && waitsForLook(planning, current),
  );
  const changed = () => {
    loaded.reload();
    chat.reload();
  };
  const page = (
    <article class="screen build-page">
      {older && <OlderBuild href={buildPath(project, step, latest)} />}
      <Head project={project} view={view} />
      <CommandPermissions project={project} />
      <BuildSections
        project={project}
        view={view}
        plan={plan ?? null}
        plans={plans}
        step={current}
        answer={actions.answer}
        accept={actions.accept}
        onChanged={changed}
        onSent={() => setFollowing(true)}
      />
    </article>
  );
  return (
    <Memory at={`build/${step}/${run}`}>
      {current ? (
        <PageWithChat
          title="Builder chat"
          state={<BuilderState view={view} />}
          holds={view.stretches.length + view.waiting.length}
          chat={
            <BuilderChat
              project={project}
              step={current}
              view={view}
              answer={actions.answer}
              sendBackAllowed={actions.sendBack}
              onChanged={changed}
            />
          }
        >
          {page}
        </PageWithChat>
      ) : (
        page
      )}
    </Memory>
  );
}

// Each build has a page of its own: moving to another build starts it afresh.
export const BuildScreen = (props: Props) => <BuildRun key={props.run} {...props} />;
