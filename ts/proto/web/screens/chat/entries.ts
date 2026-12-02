import type { ChatEvent } from "../../api/chat.ts";

type Added = Extract<ChatEvent, { tool: "add" }>;
// One entry of a record, as a part holds it. A record with one entry is held under the record's
// own ID, an entry of a record with several under the entry's. The server reads the same
// (server/chats/entries.ts).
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

// What later records took over, by what held it before: a record that extends an entry holds it
// from then on, and so does a record that folds further entries into it.
export const extendedIn = (events: readonly ChatEvent[]): ReadonlySet<string> =>
  new Set(
    events.flatMap((event) =>
      event.kind === "call" && event.tool === "add" && event.extends !== undefined
        ? [event.extends, ...(event.merges ?? [])]
        : [],
    ),
  );
