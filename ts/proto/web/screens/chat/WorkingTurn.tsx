import { useMemo } from "preact/hooks";
import type { Chat } from "../../api/chat.ts";
import { Working } from "../../parts/chat/Entry.tsx";
import { useNow } from "../../parts/useNow.ts";
import { TurnSteps } from "./TurnSteps.tsx";

const TICK_MS = 1000;
type Shown = Pick<Chat, "status" | "turn" | "project"> & {
  readonly roadmap: { readonly parts: readonly { readonly id: string; readonly name: string }[] };
};

// What stands above the chat's field while the session's turn runs, and stays there as the chat
// scrolls: that it works and for how long, and under it what the turn has done so far. Both go
// when the turn ends, since the chat then shows what it made.
export function WorkingTurn({ chat }: { readonly chat: Shown }) {
  const now = useNow(TICK_MS);
  const parts = useMemo(
    () => new Map(chat.roadmap.parts.map((part) => [part.id, part.name])),
    [chat.roadmap.parts],
  );
  return (
    <div class="turn-pinned">
      {chat.turn ? (
        <>
          <Working text="The session is working" since={chat.turn.since} now={now} />
          <TurnSteps
            turn={chat.turn}
            status={chat.status}
            now={now}
            project={chat.project}
            parts={parts}
          />
        </>
      ) : (
        <Working text={chat.status} />
      )}
    </div>
  );
}
