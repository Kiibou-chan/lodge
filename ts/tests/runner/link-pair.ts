import type { Link, LinkEvents } from "#core";

export interface LinkEnd {
  readonly link: Link;
  // The events this end receives; frames sent before it joins wait for it.
  join(events: LinkEvents): void;
  // Every later send from this end answers false and delivers nothing.
  drop(): void;
}
// Two in-memory ends of one link: a frame sent at one end reaches the other at once.
export function linkPair(): readonly [LinkEnd, LinkEnd] {
  let closed = false;
  const ends = [0, 1].map(() => ({
    events: null as LinkEvents | null,
    waiting: [] as string[],
    dropping: false,
  }));
  const shut = (code: number, reason: string): void => {
    if (closed) return;
    closed = true;
    for (const end of ends) end.events?.closed(code, reason);
  };
  const make = (self: number): LinkEnd => {
    const mine = ends[self] as (typeof ends)[number];
    const other = ends[1 - self] as (typeof ends)[number];
    return {
      link: {
        send(text) {
          if (closed || mine.dropping) return false;
          if (other.events) other.events.message(text);
          else other.waiting.push(text);
          return true;
        },
        close: shut,
      },
      join(events) {
        mine.events = events;
        for (const text of mine.waiting.splice(0)) events.message(text);
      },
      drop() {
        mine.dropping = true;
      },
    };
  };
  return [make(0), make(1)];
}
