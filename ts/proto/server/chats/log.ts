import type { ChatEvent, Fresh } from "./types.ts";

// One chat's list of events, in the order they happened.
export function chatLog(project: string) {
  const events: ChatEvent[] = [];
  // The time the next events carry, while a seed replays a past chat.
  let past: string | null = null;
  const now = () => past ?? new Date().toISOString();
  return {
    project,
    events: events as readonly ChatEvent[],
    seen: new Set<string>(),
    now,
    backdate(at: string | null) {
      past = at;
    },
    put(event: Fresh): ChatEvent {
      const made = {
        ...event,
        id: `c-${String(events.length + 1).padStart(3, "0")}`,
        at: now(),
      } as ChatEvent;
      events.push(made);
      return made;
    },
  };
}
export type ChatLog = ReturnType<typeof chatLog>;
