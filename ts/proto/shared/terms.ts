// The terms of a project as its chat's list gives them: words that mean something particular in
// the project, what each means there, where it comes from, who settled it and when, and the
// records that use it. The server and the page both read them from here.
import { type AddCall, heldOf, notReplaced, takenOver } from "./held.ts";
import type { Listed } from "./planCalls.ts";
import { visible } from "./takeback.ts";

export type TermCall =
  // A word with its meaning in the project; the event's ID names the term from then on.
  // `replaces` is the term this one corrects, which is not current from then on.
  | {
      readonly tool: "term";
      readonly word: string;
      readonly means: string;
      // The records and chat entries the meaning comes from.
      readonly from: readonly string[];
      readonly area?: string;
      readonly replaces?: string;
    }
  // The person confirmed a term as it stands.
  | { readonly tool: "term-confirm"; readonly term: string }
  // The person removed a term; it is not current from then on.
  | { readonly tool: "term-remove"; readonly term: string };

// Who settled a term, how, and when: the session defined it, or the person approved the
// session's meaning, or changed it.
export interface Settled {
  readonly by: "you" | "the session";
  readonly how: "defined" | "approved" | "changed";
  readonly at: string;
}
// A meaning a term had before it was replaced.
export interface Earlier {
  readonly id: string;
  readonly means: string;
  readonly settled: Settled;
}
export interface Term {
  readonly id: string;
  readonly word: string;
  readonly means: string;
  readonly area: string | null;
  readonly from: readonly string[];
  readonly settled: Settled;
  // The records that use the word, by the ID of the entry that holds them.
  readonly uses: readonly string[];
  // The meanings it replaced, the latest first.
  readonly earlier: readonly Earlier[];
}
// A record as text: one entry of a standing record, under the ID of the entry.
export interface RecordText {
  readonly id: string;
  // What holds it in a chat: the record's own ID where the record has one entry, else the entry's.
  readonly key: string;
  readonly title: string;
  readonly text: string;
}
// A stretch of a text: plain, or a use of the term it names.
export interface Segment {
  readonly text: string;
  readonly term?: string;
}

type Add = Listed & AddCall & { readonly text?: string };
type Event = Listed & Readonly<Record<string, unknown>>;
type Span = readonly [start: number, end: number];

const LETTERS = "[\\p{L}\\p{N}_-]";
const escaped = (word: string) =>
  word
    .trim()
    .split(/\s+/u)
    .map((each) => each.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"))
    .join("\\s+");

// Where a word stands in a text: the whole word, in any case, with a plural "s".
export function wordMatches(text: string, word: string): readonly Span[] {
  if (word.trim() === "") return [];
  const found = new RegExp(`(?<!${LETTERS})${escaped(word)}s?(?!${LETTERS})`, "giu");
  return [...text.matchAll(found)].map((each) => [each.index, each.index + each[0].length]);
}
const uses = (record: RecordText, word: string) =>
  wordMatches(record.title, word).length > 0 || wordMatches(record.text, word).length > 0;

// A time as the day it falls on in the reader's own zone, `2026-12-01`.
export function dayOf(at: string): string {
  const time = new Date(at);
  if (Number.isNaN(time.getTime())) return at.slice(0, 10);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${time.getFullYear()}-${two(time.getMonth() + 1)}-${two(time.getDate())}`;
}

const callsOf = (events: readonly Listed[]) =>
  visible(events).filter((event): event is Event => event.kind === "call");

// The entries of the chat's records that stand, as text.
export function usesOf(events: readonly Listed[]): readonly RecordText[] {
  const adds = callsOf(events).filter((event) => event.tool === "add") as unknown as readonly Add[];
  const taken = takenOver(adds);
  return notReplaced(adds)
    .flatMap((add) =>
      heldOf(add).map((held) => ({
        id: held.entry,
        key: held.key,
        title: held.title,
        text: add.entries?.find((each) => each.id === held.key)?.text ?? add.text ?? "",
      })),
    )
    .filter((each) => !taken.has(each.key));
}

// The current terms in the order they were recorded, each with the meanings it replaced.
export function termsOf(events: readonly Listed[]): readonly Term[] {
  const made = new Map<string, Event>();
  const confirmed = new Map<string, string>();
  const removed = new Set<string>();
  for (const event of callsOf(events)) {
    if (event.tool === "term-remove") removed.add(String(event["term"]));
    if (event.tool === "term") made.set(event.id, event);
    if (event.tool === "term-confirm") confirmed.set(String(event["term"]), event.at);
  }
  const replaced = new Set([...made.values()].map((each) => each["replaces"]));
  const records = usesOf(events);
  const settled = (event: Event): Settled =>
    confirmed.has(event.id)
      ? { by: "you", how: "approved", at: confirmed.get(event.id) ?? event.at }
      : event.by === "person"
        ? { by: "you", how: "changed", at: event.at }
        : { by: "the session", how: "defined", at: event.at };
  // Where the first term of a term's chain stands among the terms made.
  const order = [...made.keys()];
  const rootOf = (event: Event): number => {
    const before = made.get(String(event["replaces"]));
    return before ? rootOf(before) : order.indexOf(event.id);
  };
  const earlierOf = (event: Event): readonly Earlier[] => {
    const before = made.get(String(event["replaces"]));
    return before
      ? [
          { id: before.id, means: String(before["means"]), settled: settled(before) },
          ...earlierOf(before),
        ]
      : [];
  };
  return [...made.values()]
    .filter((event) => !replaced.has(event.id) && !removed.has(event.id))
    .sort((a, b) => rootOf(a) - rootOf(b))
    .map((event) => {
      const word = String(event["word"]);
      return {
        id: event.id,
        word,
        means: String(event["means"]),
        area: typeof event["area"] === "string" ? event["area"] : null,
        from: (event["from"] as readonly string[] | undefined) ?? [],
        settled: settled(event),
        uses: records.filter((each) => uses(each, word)).map((each) => each.id),
        earlier: earlierOf(event),
      };
    });
}

// The current term that the ID of a term, current or replaced, stands for.
export const termFor = (terms: readonly Term[], id: string): Term | undefined =>
  terms.find((term) => term.id === id || term.earlier.some((each) => each.id === id));

// A text cut around the uses of terms, each use naming its term; where two terms meet the same
// place, the longer word holds it. Only the first use of each term is marked.
export function marked(
  text: string,
  terms: readonly { readonly id: string; readonly word: string }[],
): readonly Segment[] {
  const spans = terms
    .flatMap((term) => wordMatches(text, term.word).map(([start, end]) => ({ term, start, end })))
    .sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const taken: typeof spans = [];
  for (const span of spans)
    if (!taken.some((each) => span.start < each.end && each.start < span.end)) taken.push(span);
  taken.sort((a, b) => a.start - b.start);
  const firsts = new Set<string>();
  const once = taken.filter((span) => !firsts.has(span.term.id) && !!firsts.add(span.term.id));
  taken.splice(0, taken.length, ...once);
  const parts: Segment[] = [];
  let at = 0;
  for (const span of taken) {
    if (span.start > at) parts.push({ text: text.slice(at, span.start) });
    parts.push({ text: text.slice(span.start, span.end), term: span.term.id });
    at = span.end;
  }
  return at < text.length || parts.length === 0 ? [...parts, { text: text.slice(at) }] : parts;
}
