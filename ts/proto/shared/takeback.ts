// What the author took back, as a chat's list of calls gives it. A taken-back event stays in the
// list and is read as if it were not there, by the server and the page alike.
import { isCall, type Listed, type SetBack, type TakeBackTarget } from "./planCalls.ts";

// kept: listed as an earlier run, which can be brought back. discarded: gone for good. back:
// brought back, so its events count again.
type RunState = "kept" | "discarded" | "back";
export interface TakenBack {
  readonly id: string;
  readonly at: string;
  readonly what: TakeBackTarget;
  readonly plan: string;
  readonly text: string;
  readonly also: readonly string[];
  readonly events: readonly string[];
  readonly branches: readonly SetBack[];
  readonly state: RunState;
}

// Every taking back of a chat, and the events that are hidden now.
export function takenBackIn(events: readonly Listed[]) {
  const runs = new Map<string, TakenBack>();
  const set = (id: string, state: RunState) => {
    const run = runs.get(id);
    if (run) runs.set(id, { ...run, state });
  };
  for (const event of events)
    if (isCall(event, "take-back"))
      runs.set(event.id, {
        id: event.id,
        at: event.at,
        what: event.what,
        plan: event.plan,
        text: event.text,
        also: event.also,
        events: event.events,
        branches: event.branches,
        state: event.keep ? "kept" : "discarded",
      });
    else if (isCall(event, "bring-back")) set(event.run, "back");
    else if (isCall(event, "discard")) set(event.run, "discarded");
  const hidden = new Set(
    [...runs.values()].flatMap((run) => (run.state === "back" ? [] : run.events)),
  );
  return { runs, hidden };
}

// The events of a chat without those taken back.
export function visible<T extends Listed>(events: readonly T[]): readonly T[] {
  const { hidden } = takenBackIn(events);
  return hidden.size === 0 ? events : events.filter((event) => !hidden.has(event.id));
}
