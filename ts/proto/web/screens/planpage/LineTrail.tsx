import { listed } from "../../parts/count.ts";
import type { Trail } from "./lineTrail.ts";

interface Props {
  readonly trail: Trail;
  // Each row's number in the plan's list.
  readonly numbers: ReadonlyMap<string, number>;
}
// What serves the picked contract line: its rows, the paths through the shape that start from an
// entry naming it, and its tests; marked where nothing works on it.
export function LineTrail({ trail, numbers }: Props) {
  const rows = [...trail.rows].flatMap((id) => numbers.get(id) ?? []).toSorted((a, b) => a - b);
  const bare = rows.length === 0 && trail.paths.length === 0 && trail.tests.length === 0;
  return (
    <div class="line-trail" data-bare={bare ? "" : undefined}>
      {bare ? (
        <p>Nothing works on this line yet: no step, no path through the shape, and no test.</p>
      ) : (
        <>
          <p>
            <span class="label">Rows</span> {rows.length === 0 ? "None" : listed(rows.map(String))}
          </p>
          <p>
            <span class="label">Paths</span>{" "}
            {trail.paths.length === 0
              ? "No entry of the shape names this line."
              : trail.paths.map((path) => (
                  <span key={path.name} class="line-trail-path">
                    <code>{path.name}</code> ({path.how})
                    {path.reaches.length > 0 && <> to {listed(path.reaches)}</>}
                  </span>
                ))}
          </p>
          <p>
            <span class="label">Tests</span>{" "}
            {trail.tests.length === 0 ? "None named for it" : listed(trail.tests)}
          </p>
        </>
      )}
    </div>
  );
}
