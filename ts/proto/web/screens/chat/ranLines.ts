// Which model a turn ran with is said once, and again only where it changes.
type RanLine = { readonly kind: "notice"; readonly ran: true; readonly text: string };

const isRan = (item: object): item is RanLine =>
  "kind" in item && item.kind === "notice" && "ran" in item && item.ran === true;

export function withoutRepeatedRan<T extends object>(items: readonly T[]): readonly T[] {
  let last: string | undefined;
  return items.filter((item) => {
    if (!isRan(item)) return true;
    const repeated = item.text === last;
    last = item.text;
    return !repeated;
  });
}
