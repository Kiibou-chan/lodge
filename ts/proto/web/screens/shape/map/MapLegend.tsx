// What the map's lines mean.
export function MapLegend({ arrow, backs }: { readonly arrow: string; readonly backs: boolean }) {
  return (
    <p class="meta shape-legend">
      <svg width="30" height="10" aria-hidden="true">
        <path class="legend-line" d="M 0 5 H 29" marker-end={`url(#${arrow})`} />
      </svg>
      Points to what it uses; lines to one name join before they reach it.
      {backs && (
        <>
          <svg width="30" height="10" aria-hidden="true">
            <path class="legend-back" d="M 0 5 H 29" marker-end={`url(#${arrow})`} />
          </svg>
          Runs from right to left, against the order of the files.
        </>
      )}
    </p>
  );
}
