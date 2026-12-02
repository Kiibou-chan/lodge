import type { ChatEvent } from "./types.ts";

type Suggested = Extract<ChatEvent, { tool: "name-suggest" }>;

// The name the session suggests for the project, while it waits for the person: the latest
// suggestion, unless she has named the project or kept its name since. The page reads the same
// from the same list (web/screens/chat/view.ts).
export function suggestedName(events: readonly ChatEvent[]): Suggested | null {
  let waits: Suggested | null = null;
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "name-suggest") waits = event;
    if (event.tool === "rename" || event.tool === "name-dismiss") waits = null;
  }
  return waits;
}
