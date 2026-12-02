import type { Point } from "./view.ts";

// The open points while the session still works: their questions only, since the session may
// yet withdraw or reword one. The form to answer in takes their place once the turn has ended.
export function PointsSoFar({ points }: { readonly points: readonly Point[] }) {
  return (
    <section class="points-form" aria-labelledby="points-so-far-title">
      <h2 class="label" id="points-so-far-title">
        Open points so far
      </h2>
      <ol>
        {points.map((point) => (
          <li key={point.id}>
            <p class="point-question">{point.text}</p>
          </li>
        ))}
      </ol>
      <p class="meta">Answer after the session’s turn has finished.</p>
    </section>
  );
}
