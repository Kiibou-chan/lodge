import type { ComponentChildren } from "preact";

interface Props {
  readonly children: ComponentChildren;
  readonly onClick?: () => void;
  readonly variant?: "primary" | "plain" | "quiet";
  readonly type?: "button" | "submit";
  readonly disabled?: boolean;
}
export function Button({ children, onClick, variant = "plain", type = "button", disabled }: Props) {
  return (
    <button class={`btn btn-${variant}`} type={type} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}
