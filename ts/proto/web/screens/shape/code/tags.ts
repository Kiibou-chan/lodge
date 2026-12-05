import type { EntryHow, ShapeEntry } from "../../../../shared/shapeTypes.ts";

export interface Start {
  readonly name: string;
  readonly how: EntryHow;
  // The keys of the names it calls first.
  readonly targets: readonly string[];
}

// Where paths start, each with the names it calls first; a reference that names nothing is left
// out.
export function startsOf(
  entries: readonly ShapeEntry[],
  resolve: (ref: string) => string | null,
): readonly Start[] {
  return entries.map((entry) => ({
    name: entry.name,
    how: entry.how,
    targets: [
      ...new Set(
        entry.uses.flatMap((ref) => {
          const key = resolve(ref);
          return key === null ? [] : [key];
        }),
      ),
    ],
  }));
}
