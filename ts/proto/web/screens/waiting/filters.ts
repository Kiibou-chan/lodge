import type { WaitingItem } from "../../api/types.ts";
import { KINDS } from "./kinds.ts";

export interface Filter {
  readonly project: string | null;
  readonly tone: string | null;
}
export const NO_FILTER: Filter = { project: null, tone: null };

export interface Choice {
  readonly value: string;
  readonly label: string;
  readonly count: number;
}
function counted(values: readonly string[], label: (value: string) => string): Choice[] {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ value, label: label(value), count }));
}
const toneLabel = (tone: string) =>
  Object.values(KINDS).find((kind) => kind.tone === tone)?.label ?? tone;

export const projectChoices = (items: readonly WaitingItem[]) =>
  counted(
    items.map((item) => item.project),
    (project) => project,
  );
// Kinds are filtered by tone, so Start and Started count as one.
export const toneChoices = (items: readonly WaitingItem[]) =>
  counted(
    items.map((item) => KINDS[item.kind].tone),
    toneLabel,
  );
// The filter without a choice that no item answers to any more, which would leave nothing to press.
export function present(items: readonly WaitingItem[], filter: Filter): Filter {
  const has = (choices: readonly Choice[], value: string | null) =>
    choices.some((choice) => choice.value === value) ? value : null;
  return {
    project: has(projectChoices(items), filter.project),
    tone: has(toneChoices(items), filter.tone),
  };
}
export const matching = (items: readonly WaitingItem[], filter: Filter) =>
  items.filter(
    (item) =>
      (filter.project === null || item.project === filter.project) &&
      (filter.tone === null || KINDS[item.kind].tone === filter.tone),
  );
