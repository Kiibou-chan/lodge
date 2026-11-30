import { ChevronDown, ChevronRight, type LucideIcon } from "lucide-preact";
import type { ComponentChildren } from "preact";

interface Props {
  readonly title: string;
  // What the group's items have in common, drawn before the title in the group's tone.
  readonly icon?: LucideIcon;
  readonly tone?: string | undefined;
  // What the heading says about the group while it is folded too, such as how many items it has.
  readonly facts: ComponentChildren;
  readonly folded: boolean;
  readonly onFold: () => void;
  // How many items the group leaves out; absent for a group that always shows all of them.
  readonly rest?: number | undefined;
  // Shows the whole group, or its first few items again.
  readonly onLength?: () => void;
  readonly children: ComponentChildren;
}
// One group of a long list under a heading that folds it.
export function ListGroup({
  title,
  icon: Icon,
  tone,
  facts,
  folded,
  onFold,
  rest,
  onLength,
  children,
}: Props) {
  const Chevron = folded ? ChevronRight : ChevronDown;
  return (
    <section class="group" data-tone={tone}>
      <h2>
        <button type="button" aria-expanded={!folded} onClick={onFold}>
          <Chevron size={15} aria-hidden="true" />
          {Icon && <Icon class="group-icon" size={15} aria-hidden="true" />}
          <span class="group-title">{title}</span>
          <span class="group-facts">{facts}</span>
        </button>
      </h2>
      {!folded && children}
      {!folded && rest !== undefined && onLength && (
        <button type="button" class="group-more" onClick={onLength}>
          {rest > 0 ? `Show ${rest} more` : "Show fewer"}
        </button>
      )}
    </section>
  );
}
