import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";
import { readChanges } from "../../api/takeback.ts";
import { listed } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { useLoad } from "../../parts/useLoad.ts";
import { BuiltMap } from "./BuiltMap.tsx";
import { Changes } from "./Changes.tsx";
import { CheckGrid } from "./CheckGrid.tsx";
import { ChoiceCards } from "./ChoiceCards.tsx";
import { gridOf } from "./checkGrid.ts";
import { diffsOf } from "./diff.ts";
import { HowItWent } from "./HowItWent.tsx";
import { LoopTimeline } from "./LoopTimeline.tsx";
import { RecordTrail } from "./RecordTrail.tsx";
import { ResultCard } from "./ResultCard.tsx";
import { RulesInUse } from "./RulesInUse.tsx";
import { TestsByLine } from "./TestsByLine.tsx";
import { stepTests } from "./testLines.ts";
import { timelineOf } from "./timeline.ts";
import { WaitBox } from "./WaitBox.tsx";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  // The plan the step is in, once the chat has loaded.
  readonly plan: Plan | null;
  readonly plans: readonly Plan[];
  readonly step: Step | undefined;
  readonly answer: boolean;
  readonly accept: boolean;
  readonly onChanged: () => void;
  readonly onSent: () => void;
}

interface Part {
  readonly title: string;
  readonly body: ComponentChildren;
  // Whether it says nothing yet, so that it folds away with the others that do not.
  readonly empty: boolean;
}

function Section({ part }: { readonly part: Part }) {
  return (
    <section class="build-section">
      <h2>{part.title}</h2>
      {part.body}
    </section>
  );
}

// Parts read together, side by side where the page is wide; one that says nothing is left out.
function Pair({ parts }: { readonly parts: readonly Part[] }) {
  const shown = parts.filter((part) => !part.empty);
  if (shown.length === 0) return null;
  return (
    <div class="build-pair">
      {shown.map((part) => (
        <Section key={part.title} part={part} />
      ))}
    </div>
  );
}

// The parts that say nothing yet, folded to one line that names them.
function NothingYet({ parts }: { readonly parts: readonly Part[] }) {
  const empty = parts.filter((part) => part.empty);
  if (empty.length === 0) return null;
  const names = empty.map((part) => part.title.charAt(0).toLowerCase() + part.title.slice(1));
  return (
    <Fold name="nothing-yet" class="build-nothing build-read">
      <summary class="meta">Nothing yet in {listed(names)}</summary>
      <ul>
        {empty.map((part) => (
          <li key={part.title}>
            <p class="label">{part.title}</p>
            {part.body}
          </li>
        ))}
      </ul>
    </Fold>
  );
}

// The build's page under its head: what waits or runs and the result, then the build laid out
// against its plan with the parts read together side by side, and how it went to read.
export function BuildSections({
  project,
  view,
  plan,
  plans,
  step,
  answer,
  accept,
  onChanged,
  onSent,
}: Props) {
  const running = view.outcome === "running";
  const changes = useLoad(
    () => (view.ended === null ? Promise.resolve([]) : readChanges(project, view.step.id)),
    [project, view.step.id, view.ended],
  );
  const diffs = useMemo(() => diffsOf(changes.data ?? []), [changes.data]);
  const how = <HowItWent view={view} open={running} />;
  const tests: Part | null = plan && {
    title: "Tests by contract line",
    body: <TestsByLine view={view} plan={plan} step={step} />,
    empty: stepTests(view, plan, step).empty,
  };
  const trailed = tests && !tests.empty ? <Section part={tests} /> : null;
  const trail: Part | null =
    plan && step
      ? {
          title: "From a record to its tests",
          body: <RecordTrail view={view} plan={plan} step={step} side={trailed} />,
          empty: view.records.length === 0,
        }
      : null;
  const checks: Part = {
    title: "Checks at each checkpoint",
    body: <CheckGrid view={view} />,
    empty: gridOf(view).columns.length === 0,
  };
  const loop: Part = {
    title: "The builder's loop",
    body: <LoopTimeline view={view} diffs={diffs} />,
    empty: timelineOf(view, 0).marks.length === 0,
  };
  const choices: Part = {
    title: "The builder's choices",
    body: <ChoiceCards view={view} />,
    empty: view.choices.length === 0,
  };
  const rules: Part = {
    title: "Rules for code in use",
    body: <RulesInUse view={view} />,
    empty: view.rules.length === 0,
  };
  const all = [tests, trail, checks, loop, choices, rules].filter(
    (part): part is Part => part !== null,
  );
  return (
    <>
      <WaitBox
        project={project}
        view={view}
        answer={answer}
        accept={accept}
        onChanged={onChanged}
        onSent={onSent}
      />
      {running && how}
      <ResultCard project={project} view={view} onChanged={onChanged} />
      {plan && (
        <section class="build-section">
          <h2>Planned against built</h2>
          <BuiltMap view={view} plan={plan} plans={plans} />
        </section>
      )}
      {trail && !trail.empty ? <Section part={trail} /> : tests && <Pair parts={[tests]} />}
      <Pair parts={[checks, loop]} />
      <Pair parts={[choices, rules]} />
      <Changes view={view} diffs={diffs} />
      <NothingYet parts={all} />
      {!running && how}
    </>
  );
}
