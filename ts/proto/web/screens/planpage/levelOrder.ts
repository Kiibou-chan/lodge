// The levels of the step map with the steps of each in an order that keeps the ties from crossing:
// the first level in number order, every later step under the mean place of what it needs (a place
// is its share of the way along its level), ties broken by number.
export function orderLevels<T>(
  levels: readonly (readonly T[])[],
  keyOf: (item: T) => string,
  needsOf: (item: T) => readonly string[],
  numberOf: (item: T) => number,
): T[][] {
  const places = new Map<string, number>();
  const byNumber = (a: T, b: T) => numberOf(a) - numberOf(b);
  const placed = (level: readonly T[]) => {
    for (const [at, item] of level.entries()) places.set(keyOf(item), (at + 0.5) / level.length);
  };
  return levels.map((level, at) => {
    const meanOf = (item: T) => {
      const known = needsOf(item).flatMap((need) => places.get(need) ?? []);
      return known.length === 0 ? 0 : known.reduce((sum, each) => sum + each, 0) / known.length;
    };
    const ordered =
      at === 0
        ? [...level].sort(byNumber)
        : [...level].sort((a, b) => meanOf(a) - meanOf(b) || byNumber(a, b));
    placed(ordered);
    return ordered;
  });
}
