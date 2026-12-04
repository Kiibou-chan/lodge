import type { PlanReading } from "../../../shared/planRead.ts";
import type { Planning } from "../../../shared/plans.ts";
import { Ref } from "../../parts/Ref.tsx";
import { PlanSection } from "./PlanSection.tsx";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  // What the session last said it read; null where it said nothing yet.
  readonly reading: PlanReading | null;
}
// What the plan's session read to work the plan out, as it said: records, the contracts and
// shapes of the code of other parts and subparts, and files of the project's folder.
export function ReadSection({ project, planning, reading }: Props) {
  const name = (id: string) => `“${planning.names.get(id) ?? id}”`;
  const groups = reading && [
    {
      label: "Records",
      items: reading.records.map((id) => <Ref key={id} project={project} id={id} />),
    },
    { label: "Contracts", items: reading.contracts.map((id) => <span key={id}>{name(id)}</span>) },
    {
      label: "Shapes of the code",
      items: reading.shapes.map((id) => <span key={id}>{name(id)}</span>),
    },
    { label: "Files", items: reading.files.map((path) => <code key={path}>{path}</code>) },
  ];
  const shown = groups?.filter((group) => group.items.length > 0) ?? [];
  return (
    <PlanSection id="plan-read" empty={shown.length === 0}>
      {shown.length === 0 ? (
        <p class="meta">The session says here what it read once it has read something.</p>
      ) : (
        <dl class="plan-read">
          {shown.map((group) => (
            <div key={group.label}>
              <dt>{group.label}</dt>
              <dd>{group.items}</dd>
            </div>
          ))}
        </dl>
      )}
    </PlanSection>
  );
}
