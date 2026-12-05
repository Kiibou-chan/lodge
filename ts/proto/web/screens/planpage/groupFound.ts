import { count } from "../../parts/count.ts";
import type { Found } from "./checkFound.ts";
import { signatureLine } from "./signatureLine.ts";

// One line of the plan check: findings of one text or of one kind, with what each is about. `lead`
// counts the findings of a text said once.
export interface FoundGroup {
  readonly lead?: string;
  readonly text: string;
  readonly items: readonly [Found, ...Found[]];
  readonly by: Found["by"];
}

// The texts of the plain checks that come many at a time, said once for all of them.
const MANY: Readonly<Record<string, (n: number) => string>> = {
  "Another step or plan uses this name, so it needs a signature.": (n) =>
    `${n} names used by another step or plan have no signature.`,
  "No other step or plan uses this name, so it needs no signature: remove the signature.": (n) =>
    `${n} names that no other step or plan uses have a signature they do not need: remove the signatures.`,
  "No path from an entry of the shape reaches this name.": (n) =>
    `No path from an entry of the shape reaches these ${count(n, "name")}.`,
  "Nothing takes, returns, or holds this data structure.": (n) =>
    `Nothing takes, returns, or holds these ${count(n, "data structure")}.`,
  "No step works on this line.": (n) => `No step works on these ${count(n, "line")}.`,
  "No path from an entry of the shape reaches a name for this line.": (n) =>
    `No path from an entry of the shape reaches a name for these ${count(n, "line")}.`,
};

// Folded to its head line from this many lines on.
const OPEN_UP_TO = 3;
export const opensFor = (lines: readonly unknown[]) => lines.length <= OPEN_UP_TO;
// The head of the plan check counts the findings, which one line can hold many of.
export const checkHead = (found: readonly Found[]) =>
  `The plan check finds ${count(found.length, "thing")}`;

// The findings one line each: those about signatures of one kind, and those with the same text from
// the same kind of check, are one line with its names after it, in the order of the first of each.
export function groupFound(found: readonly Found[]): readonly FoundGroup[] {
  const groups = new Map<string, [Found, ...Found[]]>();
  for (const each of found) {
    const key = `${each.by}|${each.signature ? `signature|${each.signature.kind}` : each.text}`;
    const group = groups.get(key);
    if (group) group.push(each);
    else groups.set(key, [each]);
  }
  return [...groups.values()].map((items) => {
    const [first] = items;
    const by = first.by;
    if (items.length === 1) return { text: first.text, items, by };
    if (first.signature)
      return {
        text: signatureLine(
          first.signature.kind,
          items.map((each) => each.signature?.thing ?? null),
        ),
        items,
        by,
      };
    const many = MANY[first.text];
    return many
      ? { text: many(items.length), items, by }
      : { lead: `${items.length} findings:`, text: first.text, items, by };
  });
}
