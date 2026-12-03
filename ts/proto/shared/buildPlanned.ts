// What a build wrote against what the shape of the code planned for its step: each planned name
// written, changed, or not touched, and the names the builder wrote that no plan foresaw. The
// server's plain check and the build's page both read it from here.
import type { BuildEntry } from "./build.ts";

// written: a new name the build wrote. changed: a name there before that the build changed.
// untouched: planned for the step, and neither named at a checkpoint nor in a written file.
// unplanned: a name of the builder's own.
export type Mark = "written" | "changed" | "untouched" | "unplanned";
export const MARKS: readonly Mark[] = ["written", "changed", "untouched", "unplanned"];

export interface PlannedName {
  readonly path: string;
  readonly name: string;
  // "changed" and "exists" mark a name that was there before the step.
  readonly state?: string | undefined;
}
interface Unplanned {
  readonly name: string;
  readonly files: readonly string[];
}
export interface AgainstPlan {
  // Each planned name's mark, by `path:name`.
  readonly marks: ReadonlyMap<string, Mark>;
  readonly unplanned: readonly Unplanned[];
}

export const plannedKey = (name: PlannedName) => `${name.path}:${name.name}`;

export function againstPlan(
  planned: readonly PlannedName[],
  entries: readonly BuildEntry[],
): AgainstPlan {
  const points = entries.flatMap((entry) => (entry.kind === "checkpoint" ? [entry] : []));
  const named = new Set(
    points.flatMap((point) => (point.point === "thing" && point.thing ? [point.thing] : [])),
  );
  const written = new Set(
    entries.flatMap((entry) =>
      entry.kind === "write" ? [entry.path] : entry.kind === "checkpoint" ? entry.files : [],
    ),
  );
  const marks = new Map(
    planned.map((name) => {
      const touched = named.has(name.name) || written.has(name.path);
      const before = name.state === "changed" || name.state === "exists";
      const mark: Mark = !touched ? "untouched" : before ? "changed" : "written";
      return [plannedKey(name), mark] as const;
    }),
  );
  const names = new Set(planned.map((name) => name.name));
  const own = new Map<string, Set<string>>();
  for (const point of points)
    if (point.own && point.thing && !names.has(point.thing))
      for (const file of point.files.length > 0 ? point.files : [""])
        own.set(point.thing, (own.get(point.thing) ?? new Set()).add(file));
  return {
    marks,
    unplanned: [...own].map(([name, files]) => ({
      name,
      files: [...files].filter((file) => file !== ""),
    })),
  };
}

// The count of each mark, in the order of `MARKS`.
export function markCounts(against: AgainstPlan): Readonly<Record<Mark, number>> {
  const counts: Record<Mark, number> = { written: 0, changed: 0, untouched: 0, unplanned: 0 };
  for (const mark of against.marks.values()) counts[mark] += 1;
  counts.unplanned = against.unplanned.length;
  return counts;
}
