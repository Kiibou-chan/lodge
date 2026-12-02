import type { Chat } from "../../api/chat.ts";
import { Working } from "../../parts/chat/Entry.tsx";
import { useNow } from "../../parts/useNow.ts";
import { TurnSteps } from "./TurnSteps.tsx";

const TICK_MS = 1000;

// The end of a chat while the session's turn runs: that it works and for how long, and under it
// what the turn has done so far. Both go when the turn ends, since the chat then shows what it
// made.
export function WorkingTurn({ chat }: { readonly chat: Pick<Chat, "status" | "turn"> }) {
  const now = useNow(TICK_MS);
  if (!chat.turn) return <Working text={chat.status} />;
  return (
    <>
      <Working text="The session is working" since={chat.turn.since} now={now} />
      <TurnSteps turn={chat.turn} status={chat.status} now={now} />
    </>
  );
}
