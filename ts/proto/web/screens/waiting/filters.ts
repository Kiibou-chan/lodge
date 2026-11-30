import type { WaitingItem } from "../../api/types.ts";
import { labelOf } from "../../state/marks.ts";

export interface Choice {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}
export function projectChoices(items: readonly WaitingItem[]): Choice[] {
  const counts = new Map<string, number>();
  for (const { project } of items) counts.set(project, (counts.get(project) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, label: labelOf(value), count }));
}
// The chosen project, unless nothing waits there any more, which would leave nothing to press.
export const present = (items: readonly WaitingItem[], project: string | null) =>
  items.some((item) => item.project === project) ? project : null;
