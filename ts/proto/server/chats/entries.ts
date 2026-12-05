import { type Held, heldOf, notReplaced, takenOver } from "../../shared/held.ts";
import type { ChatEvent } from "./types.ts";

export { type Held, heldOf };

type Added = Extract<ChatEvent, { tool: "add" }>;
// The adds of a chat.
export const addsOf = (events: readonly ChatEvent[]): readonly Added[] =>
  events.filter((event): event is Added => event.kind === "call" && event.tool === "add");
// The records of a chat that stand: no later record replaced them.
export const standingRecords = (events: readonly ChatEvent[]): readonly Added[] =>
  notReplaced(addsOf(events));
// The entries of a chat that stand, each under what holds it now.
export function standingHeld(events: readonly ChatEvent[]): readonly Held[] {
  const taken = takenOver(addsOf(events));
  return standingRecords(events)
    .flatMap(heldOf)
    .filter((held) => !taken.has(held.key));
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
