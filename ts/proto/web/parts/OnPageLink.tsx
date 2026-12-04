import type { ComponentChildren } from "preact";

interface Props {
  // The ID of the element on this page the link leads to.
  readonly to: string;
  readonly class?: string;
  readonly children: ComponentChildren;
}
// A link to another place on the same page, which scrolls there without changing the address.
export function OnPageLink({ to, class: className, children }: Props) {
  return (
    <a
      class={className}
      href={`#${to}`}
      onClick={(event) => {
        event.preventDefault();
        const target = document.getElementById(to);
        // A fold that hides the place is unfolded first.
        for (
          let fold = target?.closest("details:not([open])");
          fold instanceof HTMLDetailsElement;
          fold = fold.parentElement?.closest("details:not([open])")
        )
          fold.open = true;
        target?.scrollIntoView({ block: "start", behavior: "smooth" });
      }}
    >
      {children}
    </a>
  );
}
