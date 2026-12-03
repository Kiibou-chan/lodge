// An arrow head for the end of a drawn line, pointing along it; at a line's start it points back
// into where the line starts.
export function ArrowHead({ id }: { readonly id: string }) {
  return (
    <marker
      id={id}
      viewBox="0 0 8 8"
      refX="7"
      refY="4"
      markerWidth="7"
      markerHeight="7"
      orient="auto-start-reverse"
      markerUnits="userSpaceOnUse"
    >
      <path class="arrow-head" d="M 0 0.5 L 7.5 4 L 0 7.5 z" />
    </marker>
  );
}
