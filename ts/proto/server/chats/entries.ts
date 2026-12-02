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
