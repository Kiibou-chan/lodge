import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import type { Plan, Step } from "../../../shared/plans.ts";
import { readChanges } from "../../api/takeback.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { BuiltMap } from "./BuiltMap.tsx";
import { Changes } from "./Changes.tsx";
import { CheckGrid } from "./CheckGrid.tsx";
import { ChoiceCards } from "./ChoiceCards.tsx";
import { diffsOf } from "./diff.ts";
import { HowItWent } from "./HowItWent.tsx";
import { LoopTimeline } from "./LoopTimeline.tsx";
import { RecordTrail } from "./RecordTrail.tsx";
import { ResultCard } from "./ResultCard.tsx";
import { RulesInUse } from "./RulesInUse.tsx";
import { TestsByLine } from "./TestsByLine.tsx";
import { WaitBox } from "./WaitBox.tsx";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  // The plan the step is in, once the chat has loaded.
  readonly plan: Plan | null;
  readonly plans: readonly Plan[];
  readonly step: Step | undefined;
  readonly onChanged: () => void;
}

function Section({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ComponentChildren;
}) {
  return (
    <section class="build-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

// The build's page under its head: what waits or runs, the result, then the build laid out
// against its plan, and how it went to read.
export function BuildSections({ project, view, plan, plans, step, onChanged }: Props) {
  const running = view.outcome === "running";
  const changes = useLoad(
    () => (view.ended === null ? Promise.resolve([]) : readChanges(project, view.step.id)),
    [project, view.step.id, view.ended],
  );
  const diffs = useMemo(() => diffsOf(changes.data ?? []), [changes.data]);
  const how = <HowItWent view={view} open={running} />;
  return (
    <>
      <WaitBox project={project} view={view} onChanged={onChanged} />
      {running && how}
      <ResultCard project={project} view={view} onChanged={onChanged} />
      {plan && (
        <Section title="Planned against built">
          <BuiltMap view={view} plan={plan} plans={plans} />
        </Section>
      )}
      {plan && (
        <Section title="Tests by contract line">
          <TestsByLine view={view} plan={plan} step={step} />
        </Section>
      )}
      <Section title="Checks at each checkpoint">
        <CheckGrid view={view} />
      </Section>
      <Section title="The builder's loop">
        <LoopTimeline view={view} diffs={diffs} />
      </Section>
      <Section title="The builder's choices">
        <ChoiceCards view={view} />
      </Section>
      {plan && step && (
        <Section title="From a record to its tests">
          <RecordTrail view={view} plan={plan} step={step} />
        </Section>
      )}
      <Section title="Rules for code in use">
        <RulesInUse view={view} />
      </Section>
      <Changes view={view} diffs={diffs} />
      {!running && how}
    </>
  );
}
