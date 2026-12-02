import { heldOf } from "./entries.ts";
import type { ChatEvent } from "./types.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
// One entry as a session's `add` or `replace` gives it. `id` is the entry of the replaced record
// that it corrects; without it the entry is new.
export interface EntryNote {
  readonly id?: string;
  readonly title: string;
  readonly text: string;
  readonly part?: string;
}

const CUT =
  '"entries" is for a decision about things that stand side by side, each with "title" and "text": give two or more, or leave it out';

// The entries a call names, checked: each with a title and a text, a part of the project where
// it names one, and, in a `replace`, the entry it corrects where it corrects one. Undefined
// where the call names none. `replaced` is the record a `replace` corrects.
export function entriesIn(
  given: unknown,
  partOf: (id: unknown) => string,
  replaced: Added | null,
): readonly EntryNote[] | undefined {
  const old = replaced ? heldOf(replaced).map((held) => held.entry) : [];
  if (given === undefined) {
    if (old.length > 1)
      throw new Error(
        `this record has ${old.length} entries (${old.join(", ")}): give "entries", and in each the "entry" it corrects; an entry you leave out is retired, and one without "entry" is new`,
      );
    return undefined;
  }
  if (!Array.isArray(given) || given.length + old.length < 2 || (!replaced && given.length < 2))
    throw new Error(CUT);
  const notes = (given as Readonly<Record<string, unknown>>[]).map((each) => {
    const { title, text, part, entry } = each;
    if (
      typeof title !== "string" ||
      title.trim() === "" ||
      typeof text !== "string" ||
      text.trim() === ""
    )
      throw new Error(CUT);
    if (entry !== undefined && !replaced)
      throw new Error('"entry" names the entry a replace corrects: leave it out in add');
    if (entry !== undefined && !old.includes(entry as string))
      throw new Error(
        `no entry ${String(entry)} in the record you replace: its entries are ${old.join(", ")}`,
      );
    return {
      ...(entry !== undefined ? { id: entry as string } : {}),
      title,
      text,
      ...(part == null ? {} : { part: partOf(part) }),
    };
  });
  const named = notes.flatMap((each) => each.id ?? []);
  if (new Set(named).size < named.length)
    throw new Error('two of "entries" correct the same entry: name each entry once');
  if (notes.length === 0) throw new Error(CUT);
  return notes;
}

// A record's statement as a check reads it: with its entries beneath, where it has several.
export const withEntries = (
  text: string,
  entries: readonly Pick<EntryNote, "title" | "text">[] = [],
) =>
  entries.length < 2
    ? text
    : `${text}\nIts entries, each a part of the specification:\n${entries.map((each) => `- ${each.title}: ${each.text}`).join("\n")}`;

// A record's statement as a check reads it where the record takes over an earlier entry: what
// that entry said is settled, so only what is new is read against the quote.
export const withEarlier = (text: string, extended: boolean, before: string | undefined) =>
  extended
    ? `${text}\nThis record rewrites an entry that an earlier record made${before === undefined ? "" : `, which said: “${before}”`}. What the earlier entry said is settled: read only what this record adds to it against the quote.`
    : text;

const words = (title: string) => new Set(title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
// The entry among these whose whole title a new record's title contains, which is how a second
// entry about the same thing usually shows: "Web view is read-only" beside "Web view".
export function sameSubject<T extends { readonly title: string }>(
  title: string,
  held: readonly T[],
): T | undefined {
  const given = words(title);
  return held.find((each) => {
    const theirs = [...words(each.title)];
    return theirs.length > 0 && theirs.every((word) => given.has(word));
  });
}
