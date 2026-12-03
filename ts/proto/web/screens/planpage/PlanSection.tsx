import type { ComponentChildren } from "preact";

// The sections of a plan's page in their order, with the address of each.
export const SECTIONS = [
  { id: "plan-contract", title: "Contract" },
  { id: "plan-rows", title: "Rows" },
  { id: "plan-shape", title: "Shape of the code" },
  { id: "plan-questions", title: "Questions and decisions" },
  { id: "plan-read", title: "What the session read" },
] as const;
type SectionId = (typeof SECTIONS)[number]["id"];

interface Props {
  readonly id: SectionId;
  // How far what the section shows is, as a chip beside its heading.
  readonly stands?: { readonly text: string; readonly tone?: string | undefined } | null;
  readonly children: ComponentChildren;
}
export function PlanSection({ id, stands, children }: Props) {
  const title = SECTIONS.find((each) => each.id === id)?.title;
  return (
    <section class="plan-section" id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>
        {title}
        {stands && (
          <span class="step-chip" data-tone={stands.tone}>
            {stands.text}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}
