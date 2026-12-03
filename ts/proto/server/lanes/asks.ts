// What waited or waits for the author in one chat, each from when it was asked to when it was
// answered, merged into bars where they overlap.
import type { Ask, Bar } from "../../shared/lanes.ts";
import type { ChatEvent } from "../chats/types.ts";

// One thing asked of the author, and when it stopped waiting; null while it waits.
export interface Asked {
  readonly from: string;
  readonly to: string | null;
  readonly ask: Ask;
}
type Call = Extract<ChatEvent, { kind: "call" }>;
const callsOf = (events: readonly ChatEvent[]) =>
  events.filter((event): event is Call => event.kind === "call");

// The proposals and open points of one chat, each until it was answered, taken back, or put in
// place by a newer one.
export function askedIn(own: readonly ChatEvent[], all: readonly ChatEvent[]): Asked[] {
  const calls = callsOf(all);
  const place = new Map(all.map((event, index) => [event.id, index]));
  const after = (later: Call, event: Call) =>
    (place.get(later.id) ?? 0) > (place.get(event.id) ?? 0);
  const firstAt = (found: readonly Call[]) => found[0]?.at ?? null;
  const asked: Asked[] = [];
  for (const event of callsOf(own)) {
    if (event.tool === "propose") {
      const ends = calls.filter(
        (later) =>
          after(later, event) &&
          (((later.tool === "answer" || later.tool === "retract") &&
            later.proposal === event.id) ||
            (later.tool === "propose" &&
              later.operation === event.operation &&
              later.value === event.value)),
      );
      // A proposal the session gave the go itself never waited for her.
      if (ends[0]?.tool === "answer" && ends[0].by === "session") continue;
      asked.push({
        from: event.at,
        to: firstAt(ends),
        ask: { kind: "proposal", id: event.id, text: event.title },
      });
    } else if (event.tool === "open-point" && event.later !== true) {
      const ends = calls.filter(
        (later) =>
          (later.tool === "respond" && later.answers.some((each) => each.point === event.id)) ||
          (later.tool === "settle-point" && later.point === event.id) ||
          (later.tool === "add" && (later.settles ?? []).includes(event.id)),
      );
      asked.push({
        from: event.at,
        to: firstAt(ends),
        ask: { kind: "point", id: event.id, text: event.text },
      });
    }
  }
  return asked;
}

const endOf = (to: string | null) => (to === null ? Number.POSITIVE_INFINITY : Date.parse(to));
const count = (n: number) => (n === 1 ? "1 thing waits" : `${n} things wait`);

// Bars of what waited for the author: asks whose stretches overlap are one bar. Of a bar that
// still waits, only the asks that wait are named.
export function authorBars(asked: readonly Asked[]): Bar[] {
  const sorted = [...asked].sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
  const groups: Asked[][] = [];
  for (const each of sorted) {
    const last = groups.at(-1);
    const reach = last ? Math.max(...last.map((one) => endOf(one.to))) : -1;
    if (last && Date.parse(each.from) <= reach) last.push(each);
    else groups.push([each]);
  }
  return groups.map((group) => {
    const ends = group.map((one) => endOf(one.to));
    const end = Math.max(...ends);
    const open = end === Number.POSITIVE_INFINITY;
    const asks = (open ? group.filter((one) => one.to === null) : group).map((one) => one.ask);
    const [only] = asks;
    return {
      kind: "author",
      from: group[0]?.from ?? "",
      to: open ? null : new Date(end).toISOString(),
      text: asks.length === 1 && only ? only.text : `${count(asks.length)} for you`,
      asks,
    };
  });
}
