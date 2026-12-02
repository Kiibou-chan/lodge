import type { ChatEvent } from "./types.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
// One entry of a record, as a part holds it. A record with one entry is held under the record's
// own ID, an entry of a record with several under the entry's. The page reads the same
// (web/screens/chat/entries.ts).
export interface Held {
  readonly key: string;
  readonly entry: string;
  readonly record: string;
  readonly title: string;
  readonly part?: string;
}
export const heldOf = (add: Added): readonly Held[] =>
  add.entries
    ? add.entries.map(({ id, title, part }) => ({
        key: id,
        entry: id,
        record: add.record,
        title,
        ...(part !== undefined ? { part } : {}),
      }))
    : [
        {
          key: add.record,
          entry: add.entry,
          record: add.record,
          title: add.title,
          ...(add.part !== undefined ? { part: add.part } : {}),
        },
      ];

// The records of a chat that stand: no later record replaced them.
export function standingRecords(events: readonly ChatEvent[]): readonly Added[] {
  const added = events.filter(
    (event): event is Added => event.kind === "call" && event.tool === "add",
  );
  const replaced = new Set(added.map((each) => each.replaces));
  return added.filter((each) => !replaced.has(each.record));
}

// What later records took over, by what held it before: a record that extends an entry holds it
// from then on, and so does a record that folds further entries into it.
const extendedIn = (events: readonly ChatEvent[]): ReadonlySet<string> =>
  new Set(
    events.flatMap((event) =>
      event.kind === "call" && event.tool === "add" && event.extends !== undefined
        ? [event.extends, ...(event.merges ?? [])]
        : [],
    ),
  );
// The entries of a chat that stand, each under what holds it now.
export function standingHeld(events: readonly ChatEvent[]): readonly Held[] {
  const extended = extendedIn(events);
  return standingRecords(events)
    .flatMap(heldOf)
    .filter((held) => !extended.has(held.key));
}
// The entries of a chat that stand, each with what it says.
export const standingEntries = (events: readonly ChatEvent[]) =>
  standingHeld(events).map((held) => ({ ...held, text: statementOf(events, held.key) ?? "" }));
// What an entry of a chat says, by what holds it; undefined where the chat does not keep it.
export function statementOf(events: readonly ChatEvent[], key: unknown): string | undefined {
  for (const event of events) {
    if (event.kind !== "call" || event.tool !== "add") continue;
    if (event.record === key && !event.entries) return event.text;
    const entry = event.entries?.find((each) => each.id === key);
    if (entry) return entry.text;
  }
  return undefined;
}
