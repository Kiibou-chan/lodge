import type { Link, LinkEvents } from "#core";

interface LinkEnd extends Link {
  // When false, `send` answers false and delivers nothing, as a socket under back-pressure.
  writable: boolean;
}
export interface LinkPair {
  readonly a: LinkEnd;
  readonly b: LinkEnd;
  readonly closed: { code: number; reason: string } | null;
  join(a: LinkEvents, b: LinkEvents): void;
}

// Two in-memory ends of one link: a frame sent on one end is delivered to the other's events
// at once, and closing either end reports the close to both, once.
export function linkPair(): LinkPair {
  const events: { a: LinkEvents | null; b: LinkEvents | null } = { a: null, b: null };
  let closed: { code: number; reason: string } | null = null;
  const end = (to: "a" | "b"): LinkEnd => {
    const self: LinkEnd = {
      writable: true,
      send(text) {
        if (closed !== null || !self.writable) return false;
        events[to]?.message(text);
        return true;
      },
      close(code, reason) {
        if (closed !== null) return;
        closed = { code, reason };
        events.a?.closed(code, reason);
        events.b?.closed(code, reason);
      },
    };
    return self;
  };
  return {
    a: end("b"),
    b: end("a"),
    get closed() {
      return closed;
    },
    join(a, b) {
      events.a = a;
      events.b = b;
    },
  };
}
