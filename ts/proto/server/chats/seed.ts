import type { SampleSessions } from "../seed/index.ts";
import type { Chat, ChatItem } from "./types.ts";

const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

// The chat of the studio's project: two questions about the project as a whole, and no records.
function kilnChat(ids: SampleSessions): Chat {
  const say = (id: number, hours: number, by: "session" | "person", text: string): ChatItem => ({
    kind: "message",
    id: `c-${String(id).padStart(3, "0")}`,
    at: ago(hours),
    by,
    text,
  });
  return {
    project: "kiln",
    agent: "claude-code",
    state: "idle",
    status: "Ready",
    items: [
      { kind: "topic", id: "c-000", at: ago(26), title: "What blocks booking by phone" },
      say(1, 26, "person", "What is still open before members can book a firing from their phone?"),
      say(
        2,
        25.9,
        "session",
        `Three things, in the order they block:\n\n1. **The booking form** (${ids.form.task}) waits for your answers on the layout.\n2. **Storing bookings** (${ids.store}) is in its fix round after the review found a double booking.\n3. **The confirmation email** has nobody assigned and no session.\n\nThe plan (${ids.booking}) moves on once all three are done.`,
      ),
      say(3, 25.5, "person", "And the waiting list for full firings?"),
      say(
        4,
        25.4,
        "session",
        "It is a plan of its own and still at its mock.\nNothing in the booking plan depends on it.",
      ),
    ],
    open: [],
  };
}

export const initialChats = (ids: SampleSessions, shelf: Chat): Chat[] => [kilnChat(ids), shelf];
