import type { ComponentChildren } from "preact";

interface Props {
  readonly label: string;
  readonly onPress: () => void;
  readonly class?: string;
  readonly state?: string | undefined;
  readonly expanded?: boolean;
  readonly children: ComponentChildren;
}

// A part of a drawing that is pressed like a button, by pointer, Enter, or Space. A press does not
// reach the drawing behind it.
export function Pressable({ label, onPress, class: style, state, expanded, children }: Props) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
    <g
      class={style}
      data-state={state || undefined}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-expanded={expanded}
      onClick={(event) => {
        event.stopPropagation();
        onPress();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        event.stopPropagation();
        onPress();
      }}
    >
      {children}
    </g>
  );
}
