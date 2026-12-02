export const NO_PART = "No part";

// Rows under the parts they belong to, in the parts' order, and last, under no part, the rows that
// stand under none of them. A row of two parts stands under both, and a part without rows is left
// out.
export function byPart<Part extends { readonly id: string }, Row>(
  parts: readonly Part[],
  rows: readonly Row[],
  partsOf: (row: Row) => readonly string[],
): { part: Part | null; rows: Row[] }[] {
  const known = new Set(parts.map((part) => part.id));
  return [
    ...parts.map((part) => ({ part, rows: rows.filter((row) => partsOf(row).includes(part.id)) })),
    { part: null, rows: rows.filter((row) => !partsOf(row).some((id) => known.has(id))) },
  ].filter((group) => group.rows.length > 0);
}
