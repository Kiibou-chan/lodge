import type { ComponentChildren } from "preact";
import { useWidth } from "../../parts/drawing/useWidth.ts";

// The least room the side column is given before it moves under the drawing.
const SIDE = 320;
const GAP = 24;

interface Props {
  // The drawing's own width, once it is laid out.
  readonly need: number | null;
  readonly side: ComponentChildren;
  // The drawing, given the room it has across.
  readonly children: (room: number) => ComponentChildren;
}

// A drawing at the width it needs with what belongs to it in a column beside it, where the page
// has the room for both; under it where it has not.
export function Beside({ need, side, children }: Props) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const apart = need !== null && width - need - GAP >= SIDE;
  return (
    <div
      class="build-beside"
      ref={ref}
      style={apart ? { gridTemplateColumns: `${Math.ceil(need)}px minmax(0, 1fr)` } : undefined}
    >
      <div class="build-beside-drawing">{children(apart ? Math.ceil(need) : width)}</div>
      <div class="build-beside-side">{side}</div>
    </div>
  );
}
