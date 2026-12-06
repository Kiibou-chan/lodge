// What the map's lines mean.
export function MapLegend({ arrow }: { readonly arrow: string }) {
  return (
    <p class="meta shape-legend">
      <svg width="30" height="10" aria-hidden="true">
        <path class="legend-line" d="M 0 5 H 29" marker-end={`url(#${arrow})`} />
      </svg>
      Points from a folder to the folder it uses. The number counts the names that use, take, or
      return names there, and a wider line is more of them. Select a folder to open it.
    </p>
  );
}
