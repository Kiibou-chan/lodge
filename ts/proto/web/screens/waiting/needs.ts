import type { WaitingItem } from "../../api/types.ts";

// What an item needs from the person, the most pressing first.
const NEEDS = [
  { id: "stopped", title: "Work is stopped until you answer" },
  { id: "asked", title: "Questions for you" },
  { id: "rule", title: "Yours to rule" },
  { id: "know", title: "For your information" },
] as const;
type Need = (typeof NEEDS)[number];

function needOf(item: WaitingItem): Need["id"] {
  switch (item.kind) {
    case "part":
      if (item.what === "findings") return "rule";
      return item.what === "point" || item.what === "questions" || item.what === "card"
        ? "asked"
        : "stopped";
    case "thread":
      return item.session === null ? "asked" : "stopped";
    case "start":
    case "go":
    case "proposal":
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
