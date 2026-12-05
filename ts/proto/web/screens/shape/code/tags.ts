import type { EntryHow, ShapeEntry } from "../../../../shared/shapeTypes.ts";

// The step that writes a name and the lines of the contract it serves, as the doc comment says it:
// "Step 2, lines 7 and 8 of the contract". Empty where no step writes the name.
export function stepTag(number: number | null, lines: readonly number[]): string {
  if (number === null) return "";
  const last = lines.at(-1);
  if (last === undefined) return `Step ${number}`;
  const words =
    lines.length === 1
      ? `line ${last}`
      : lines.length === 2
        ? `lines ${lines[0]} and ${last}`
        : `lines ${lines.slice(0, -1).join(", ")}, and ${last}`;
  return `Step ${number}, ${words} of the contract`;
}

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
