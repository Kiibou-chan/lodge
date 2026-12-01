import type { ChatEvent } from "./types.ts";

// The records of a chat that were checked against the person's words, did not come out clean,
// and that she has not confirmed since. Such a record settles no open point yet. The page reads
// the same from the same list (web/screens/chat/checks.ts).
export function heldRecords(events: readonly ChatEvent[]): ReadonlySet<string> {
  const held = new Set<string>();
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "confirm") held.delete(event.record);
    if (event.tool !== "check" || event.of !== "record") continue;
    if (event.outcome === "clean") held.delete(event.about);
    else held.add(event.about);
  }
  return held;
}
