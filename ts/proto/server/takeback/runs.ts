// The kept runs of a project: what was taken back and kept, and whether a kept run can be brought
// back as the chat stands now.
import { isCall } from "../../shared/planCalls.ts";
import { type TakenBack, takenBackIn, visible } from "../../shared/takeback.ts";
import type { ChatEvent } from "../chats/types.ts";

// The steps, plans, and parts an event is about.
function aboutOf(event: ChatEvent): readonly string[] {
  if (event.kind !== "call") return [];
  if (isCall(event, "step")) return [event.id];
  if (isCall(event, "propose")) return [event.value];
  if (isCall(event, "overturn")) return [event.decision];
  if ("step" in event) return [event.step];
  if (isCall(event, "contract") || isCall(event, "shape") || isCall(event, "decide"))
    return [event.of];
  if ("part" in event && typeof event.part === "string") return [event.part];
  return [];
}

// What was done since a run was taken back to something it is about, which bringing it back would
// overturn; undefined where nothing was.
export function newerThan(events: readonly ChatEvent[], run: TakenBack) {
  const own = new Set(run.events);
  const about = new Set(events.filter((event) => own.has(event.id)).flatMap(aboutOf));
  const after = events.findIndex((event) => event.id === run.id);
  const later = new Set(events.slice(after + 1).map((event) => event.id));
  return visible(events).find(
    (event) => later.has(event.id) && aboutOf(event).some((id) => about.has(id)),
  );
}

// The runs that were taken back and kept, newest first.
export const keptRuns = (events: readonly ChatEvent[]) =>
  [...takenBackIn(events).runs.values()].filter((run) => run.state === "kept").reverse();
