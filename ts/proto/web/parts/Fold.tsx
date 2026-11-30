import type { DetailsHTMLAttributes } from "preact";
import { useRemembered } from "./Memory.tsx";

interface Props extends Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "open" | "name"> {
  // Tells this fold from the others in the same `Memory`.
  readonly name: string;
  // Whether it is open until the person folds or unfolds it.
  readonly open?: boolean;
}
// A `details` element that stays as the person left it.
export function Fold({ name, open = false, children, ...rest }: Props) {
  const [unfolded, setUnfolded] = useRemembered(`fold/${name}`, open);
  return (
    <details
      {...rest}
      open={unfolded}
      onToggle={(event) => {
        if (event.currentTarget.open !== unfolded) setUnfolded(event.currentTarget.open);
      }}
    >
      {children}
    </details>
  );
}
