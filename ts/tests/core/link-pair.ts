import type { Link, LinkEvents } from "#core";

interface LinkEnd extends Link {
  // When false, `send` answers false and delivers nothing, as a socket under back-pressure.
  writable: boolean;
  // The events this end receives; frames sent to it before it joins wait for it.
  join(events: LinkEvents): void;
}
export interface LinkPair {
  readonly a: LinkEnd;
  readonly b: LinkEnd;
  readonly closed: { code: number; reason: string } | null;
}

// Two in-memory ends of one link: a frame sent on one end reaches the other at once, and closing
// either end reports the close to both, once.
export function linkPair(): LinkPair {
  let closed: { code: number; reason: string } | null = null;
  const state = [0, 1].map(() => ({ events: null as LinkEvents | null, waiting: [] as string[] }));
  const make = (self: 0 | 1): LinkEnd => {
    const mine = state[self] as (typeof state)[number];
    const other = state[1 - self] as (typeof state)[number];
    const end: LinkEnd = {
      writable: true,
      send(text) {
        if (closed !== null || !end.writable) return false;
        if (other.events) other.events.message(text);
        else other.waiting.push(text);
        return true;
      },
      close(code, reason) {
        if (closed !== null) return;
        closed = { code, reason };
        for (const each of state) each.events?.closed(code, reason);
      },
      join(events) {
        mine.events = events;
        for (const text of mine.waiting.splice(0)) events.message(text);
      },
    };
    return end;
  };
  const a = make(0),
    b = make(1);
  return {
    a,
    b,
    get closed() {
      return closed;
    },
  };
}
