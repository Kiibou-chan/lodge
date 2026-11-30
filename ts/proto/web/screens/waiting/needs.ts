import type { WaitingItem } from "../../api/types.ts";
import { itemKey } from "./kinds.ts";

// What an item needs from the person, the most pressing first.
const NEEDS = [
  { id: "stopped", title: "Work is stopped" },
  { id: "asked", title: "Asked of you" },
  { id: "rule", title: "Yours to rule" },
  { id: "know", title: "To know" },
] as const;
type Need = (typeof NEEDS)[number];

function needOf(item: WaitingItem): Need["id"] {
  switch (item.kind) {
    case "thread":
      return item.session === null ? "asked" : "stopped";
    case "start":
    case "go":
      return "stopped";
    case "started":
      return "know";
    case "decision to confirm":
    case "held draft":
    case "flag":
      return "rule";
  }
}

export interface Group {
  readonly need: Need;
  // The oldest first.
  readonly items: readonly WaitingItem[];
}
// The needs something waits under, each with its items.
export function grouped(items: readonly WaitingItem[]): Group[] {
  const oldestFirst = [...items].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return NEEDS.map((need) => ({
    need,
    items: oldestFirst.filter((item) => needOf(item) === need.id),
  })).filter((group) => group.items.length > 0);
}

// The groups the person folded, and the ones she asked to see in full.
export interface GroupView {
  readonly folded: readonly string[];
  readonly full: readonly string[];
}
export const PLAIN_VIEW: GroupView = { folded: [], full: [] };
export const toggled = (ids: readonly string[], id: string) =>
  ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id];

// A group shows this many items until it is asked for the rest.
export const SHORT = 5;

// The rows a group shows: none when folded, and otherwise the first few, or all of them when asked
// or when the open item lies further down.
export function visible(
  group: Group,
  view: GroupView,
  open: string | null,
): readonly WaitingItem[] {
  if (view.folded.includes(group.need.id)) return [];
  const short = group.items.slice(0, SHORT);
  const hidesOpen =
    open !== null &&
    group.items.some((item) => itemKey(item) === open) &&
    !short.some((item) => itemKey(item) === open);
  return view.full.includes(group.need.id) || hidesOpen ? group.items : short;
}
