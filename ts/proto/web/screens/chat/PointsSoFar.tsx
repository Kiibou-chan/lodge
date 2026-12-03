import { OnPageLink } from "../../parts/OnPageLink.tsx";
import type { Point } from "./view.ts";

interface Props {
  readonly points: readonly Point[];
  // The box at the top of the page that carries the form, where one does.
  readonly box?: string | null;
}
// The open points without a form: their questions only. While the session still works it may yet
// withdraw or reword one, and the form takes their place once the turn has ended; where the box
// at the top of the page carries the form, they point there.
export function PointsSoFar({ points, box = null }: Props) {
  return (
    <section class="points-form" aria-labelledby="points-so-far-title">
      <h2 class="label" id="points-so-far-title">
        {box === null ? "Open points so far" : "Open points"}
      </h2>
      <ol>
        {points.map((point) => (
          <li key={point.id}>
            <p class="point-question">{point.text}</p>
          </li>
        ))}
      </ol>
      {box === null ? (
        <p class="meta">Answer after the session’s turn has finished.</p>
      ) : (
        <p class="meta">
          <OnPageLink to={box}>Answer the open points at the top of the page</OnPageLink>
        </p>
      )}
    </section>
  );
}
