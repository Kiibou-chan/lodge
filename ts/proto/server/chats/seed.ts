import type { SampleSessions } from "../seed/index.ts";
import { type ChatLog, chatLog } from "./log.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

// The chat of the studio's project: two questions about the project as a whole, and no records.
function kilnChat(ids: SampleSessions): ChatLog {
  const log = chatLog("kiln");
  const say = (hours: number, by: "session" | "person", text: string) => {
    log.backdate(ago(hours));
    log.put({ kind: "message", by, text });
  };
  log.backdate(ago(26));
  log.put({ kind: "call", by: "session", tool: "heading", title: "What blocks booking by phone" });
  say(26, "person", "What is still open before members can book a firing from their phone?");
  say(
    25.9,
    "session",
    `Three things, in the order they block:\n\n1. **The booking form** (${ids.form.task}) waits for your answers on the layout.\n2. **Storing bookings** (${ids.store}) is in its fix round after the review found a double booking.\n3. **The confirmation email** has nobody assigned and no session.\n\nThe plan (${ids.booking}) moves on once all three are done.`,
  );
  say(25.5, "person", "And the waiting list for full firings?");
  say(
    25.4,
    "session",
    "It is a plan of its own and still at its mock.\nNothing in the booking plan depends on it.",
  );
  log.backdate(null);
  for (const event of log.events) log.seen.add(event.id);
  return log;
}

export const initialChats = (ids: SampleSessions, shelf: ChatLog): ChatLog[] => [
  kilnChat(ids),
  shelf,
];
