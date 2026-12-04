import type { CheckName, Clash, Waiting } from "../../../shared/build.ts";

type Finding = Extract<Waiting, { kind: "finding" }>;
// What stands in the box as one thing: a single waiting item, or the findings of one check.
export type Waits =
  | { readonly kind: "one"; readonly item: Waiting }
  | { readonly kind: "group"; readonly check: CheckName; readonly items: readonly Finding[] };

// Whether a finding can be answered together with the others of its check. A clash of two checks
// and a rule against the author's say each need their own answer.
const groups = (item: Waiting, clashes: readonly Clash[]): item is Finding =>
  item.kind === "finding" &&
  item.about !== "clash" &&
  !clashes.some((each) => each.judged.id === item.id);

// The waiting items in their order, with two or more plain findings of one check as one group at
// the place of the first.
export function waitGroups(waiting: readonly Waiting[], clashes: readonly Clash[]): Waits[] {
  const placed = new Set<CheckName>();
  return waiting.flatMap((item): Waits[] => {
    if (!groups(item, clashes)) return [{ kind: "one", item }];
    const items = waiting.filter(
      (each): each is Finding => groups(each, clashes) && each.check === item.check,
    );
    if (items.length < 2) return [{ kind: "one", item }];
    if (placed.has(item.check)) return [];
    placed.add(item.check);
    return [{ kind: "group", check: item.check, items }];
  });
}
