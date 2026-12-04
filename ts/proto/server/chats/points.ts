import { visible } from "../../shared/takeback.ts";
import { heldRecords } from "./held.ts";
import { standing } from "./standing.ts";
import type { ChatEvent } from "./types.ts";

type Events = readonly ChatEvent[];
type Asked = Extract<ChatEvent, { tool: "open-point" }>;

// The open points of a chat that nothing has settled, in order. A record that waits for the
// person after its check settles none.
export function openPoints(events: Events): readonly Asked[] {
  const held = heldRecords(events);
  const settled = new Set(
    events.flatMap((event) =>
      event.kind !== "call"
        ? []
        : event.tool === "settle-point"
          ? [event.point]
          : event.tool === "add" && !held.has(event.record)
            ? (event.settles ?? [])
            : [],
    ),
  );
  return events.flatMap((event) =>
    event.kind === "call" && event.tool === "open-point" && !settled.has(event.id) ? [event] : [],
  );
}

// Of those, the ones that wait for their part's plan: the session left them for later, the
// person has not taken them up, and their part has no plan. The page reads the same from the
// same list (web/screens/chat/view.ts).
export function waitingPoints(events: Events): readonly Asked[] {
  const { ofPoint } = standing({ events });
  const planned = new Set<string>();
  const taken = new Set<string>();
  for (const event of visible(events)) {
    if (event.kind !== "call") continue;
    if (event.tool === "part-plan") planned.add(event.part);
    if (event.tool === "point-now") taken.add(event.point);
  }
  return openPoints(events).filter(
    (point) =>
      point.later === true && !taken.has(point.id) && !planned.has(ofPoint.get(point.id) ?? ""),
  );
}

// The open points that are asked now: nothing has settled them, and none waits for a part's plan.
// An answer to one could change the project's parts. The page reads the same from the same list
// (web/screens/chat/view.ts).
export function askedNow(events: Events): readonly Asked[] {
  const waiting = new Set(waitingPoints(events).map((point) => point.id));
  return openPoints(events).filter((point) => !waiting.has(point.id));
}

// The chat a point is asked and answered in: the plan's own where it was asked there, the chat of
// its part's plan where it waited for that plan and the plan was started, and otherwise the
// project's, which is null. The page reads the same from the same list (web/screens/chat/view.ts).
export function chatOf(log: { readonly events: Events }, point: Asked): string | null {
  if (point.thread !== undefined) return point.thread;
  const part = standing(log).ofPoint.get(point.id);
  const planned = visible(log.events).some(
    (event) => event.kind === "call" && event.tool === "part-plan" && event.part === part,
  );
  return point.later === true && part !== undefined && planned ? part : null;
}
// The open points asked now in a plan's own chat.
export const askedIn = (log: { readonly events: Events }, plan: { readonly of: string }) =>
  askedNow(log.events).filter((point) => chatOf(log, point) === plan.of);
