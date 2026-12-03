import type { Section } from "../../api/sections.ts";

// From how many entries on an area is long enough to ask for sections.
export const LARGE = 12;

interface Row {
  readonly entry: { readonly id: string };
  readonly depth: number;
}
export interface Block<R> {
  // The section's name, or null for the entries that are in no section yet.
  readonly name: string | null;
  readonly rows: readonly R[];
}
// An area's rows under its sections, in the sections' order and each in the area's own order. An
// entry that rests on another stays with it, whatever section it was given.
export function blocksOf<R extends Row>(rows: readonly R[], sections: readonly Section[]) {
  const given = new Map(
    sections.flatMap((section, at) => section.entries.map((entry) => [entry, at] as const)),
  );
  const blocks: R[][] = sections.map(() => []);
  const rest: R[] = [];
  let top: number | undefined;
  for (const row of rows) {
    if (row.depth === 0) top = given.get(row.entry.id);
    (top === undefined ? rest : (blocks[top] as R[])).push(row);
  }
  return [
    ...sections.map((section, at): Block<R> => ({ name: section.name, rows: blocks[at] ?? [] })),
    { name: null, rows: rest },
  ].filter((block) => block.rows.length > 0);
}
