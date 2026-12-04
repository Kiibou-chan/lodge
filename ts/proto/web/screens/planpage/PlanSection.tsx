import { type ComponentChildren, createContext } from "preact";
import { useContext } from "preact/hooks";

// The sections of a plan's page in their order, with the address of each.
export const SECTIONS = [
  { id: "plan-talk", title: "Talks" },
  { id: "plan-contract", title: "Contract" },
  { id: "plan-rows", title: "Rows" },
  { id: "plan-shape", title: "Shape of the code" },
  { id: "plan-questions", title: "Questions and decisions" },
  { id: "plan-read", title: "What the session read" },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];

// The ID of the go that a section carries while it waits for the author.
export const SECTION_GO = "plan-go";
// The section that waits for the author, with her go where a proposal waits in it. That section
// stands first on the page, and its go stands under what she gives it for.
const Yours = createContext<{ readonly id: SectionId; readonly go: ComponentChildren } | null>(
  null,
);
export const YoursHere = Yours.Provider;

interface Props {
  readonly id: SectionId;
  // How far what the section shows is, as a chip beside its heading.
  readonly stands?: { readonly text: string; readonly tone?: string | undefined } | null;
  // Set where the section has nothing to show yet: its heading and its one line then stand small.
  readonly empty?: boolean;
  readonly children: ComponentChildren;
}
export function PlanSection({ id, stands, empty = false, children }: Props) {
  const title = SECTIONS.find((each) => each.id === id)?.title;
  const yours = useContext(Yours);
  const here = yours?.id === id;
  return (
    <section
      class="plan-section"
      id={id}
      aria-labelledby={`${id}-title`}
      data-yours={here ? "" : undefined}
      data-empty={empty && !here ? "" : undefined}
    >
      <h2 id={`${id}-title`}>
        {title}
        {stands && (
          <span class="step-chip" data-tone={stands.tone}>
            {stands.text}
          </span>
        )}
      </h2>
      {children}
      {here && yours.go && (
        <div class="plan-go" id={SECTION_GO}>
          {yours.go}
        </div>
      )}
    </section>
  );
}
