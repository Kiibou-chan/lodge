// The room between the cards of the step map.
export const GAP = 16;
// The narrowest a card is, and the most columns of the map.
export const CARD_MIN = 220;
const COLUMNS = 3;

// A card is a third of the room at most, and never narrower than CARD_MIN.
export const cardWidth = (room: number) =>
  Math.max(CARD_MIN, Math.floor((room - (COLUMNS - 1) * GAP) / COLUMNS));

// The columns of the map for a room: as many cards as fit side by side, three at most; one while
// the room is not measured.
export const columnsFor = (room: number) =>
  Math.min(COLUMNS, Math.max(1, Math.floor((room + GAP) / (cardWidth(room) + GAP))));

export interface Spot {
  readonly row: number;
  readonly column: number;
}

// Where each card stands: the steps of a row side by side in number order, each under the step it
// needs (`under`, by id) where the column is free; a row with more steps than columns goes on in a
// further row, and with one column every step has a row of its own.
export function placeCards(
  rows: readonly (readonly string[])[],
  under: ReadonlyMap<string, string>,
  columns: number,
): ReadonlyMap<string, Spot> {
  const placed = new Map<string, Spot>();
  let row = 0;
  for (const level of rows)
    for (let from = 0; from < level.length; from += columns) {
      const chunk = level.slice(from, from + columns);
      let taken = -1;
      chunk.forEach((id, at) => {
        const wanted = placed.get(under.get(id) ?? "")?.column ?? 0;
        const column = Math.min(Math.max(wanted, taken + 1), columns - (chunk.length - at));
        placed.set(id, { row, column });
        taken = column;
      });
      row += 1;
    }
  return placed;
}
