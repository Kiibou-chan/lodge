import type { ComponentChildren } from "preact";
import { useMemo } from "preact/hooks";
import type { BuildView } from "../../../shared/build.ts";
import type { Plan } from "../../../shared/plans.ts";
import { readChanges } from "../../api/takeback.ts";
import { useLoad } from "../../parts/useLoad.ts";
import { BuiltMap } from "./BuiltMap.tsx";
import { Changes } from "./Changes.tsx";
import { diffsOf } from "./diff.ts";
import { HowItWent } from "./HowItWent.tsx";
import { ResultCard } from "./ResultCard.tsx";
import { WaitBox } from "./WaitBox.tsx";

interface Props {
  readonly project: string;
  readonly view: BuildView;
  // The plan the step is in, once the chat has loaded.
  readonly plan: Plan | null;
  readonly plans: readonly Plan[];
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
export function BuildSections({ project, view, plan, plans, onChanged }: Props) {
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
      <Changes view={view} diffs={diffs} />
      {!running && how}
    </>
  );
}
