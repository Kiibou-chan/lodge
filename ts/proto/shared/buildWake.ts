// What happened to the steps of a plan since the coordinator's last turn, and which of it starts
// a turn. A builder that ended and a stop by the author start one; her look and her sending a step
// back are only told in the next turn's note.
import { buildingOf, buildStarted } from "./building.ts";
import { isCall, type Listed } from "./planCalls.ts";
import { planningOf } from "./plans.ts";
import { visible } from "./takeback.ts";

export interface Happened {
  readonly step: string;
  readonly name: string;
  readonly what: "built" | "asks" | "failed" | "stopped" | "accepted" | "sent back";
  readonly text?: string;
}
const WAKING: readonly Happened["what"][] = ["built", "asks", "failed", "stopped", "accepted"];

const stepIn = (event: Listed): string | undefined =>
  "step" in event && typeof event.step === "string" ? event.step : undefined;

// What happened to the steps `steps` names (by ID, with their names) in the events from the place
// `since` on. The coordinator's own calls on a step are not told to it, nor what was taken back,
// nor a builder that never started (its caller was told), nor the stops of one press of "Stop
// building".
export function happenedSince(
  events: readonly Listed[],
  steps: ReadonlyMap<string, string>,
  since: number,
): readonly Happened[] {
  const after = new Set(events.slice(since).map((event) => event.id));
  return visible(events).flatMap((event): Happened[] => {
    if (!after.has(event.id)) return [];
    const step = stepIn(event);
    const name = step === undefined ? undefined : steps.get(step);
    if (step === undefined || name === undefined) return [];
    if (isCall(event, "built"))
      return event.unstarted ? [] : [{ step, name, what: event.outcome, text: event.text }];
    if (event.by !== "person") return [];
    if (isCall(event, "build-stop")) return event.all ? [] : [{ step, name, what: "stopped" }];
    if (isCall(event, "step-ok")) return [{ step, name, what: "accepted" }];
    if (isCall(event, "build-back")) return [{ step, name, what: "sent back", text: event.text }];
    return [];
  });
}

// Whether a turn of the coordinator starts for what happened.
export const wakes = (happened: readonly Happened[]) =>
  happened.some((each) => WAKING.includes(each.what));

// Whether what happened to the steps of a plan since the place `since` wakes its coordinator.
export function wakesSince(events: readonly Listed[], of: string, since: number): boolean {
  const planning = planningOf(events);
  const building = buildingOf(planning, of);
  if (!building) return false;
  const names = new Map(building.steps.map((step) => [step.id, step.name]));
  return wakes(happenedSince(events, names, since));
}

// The plan whose coordinator the last event wakes: a builder of a build that was started ended, or
// the author stopped one. Null for any other event.
export function wokenBy(events: readonly Listed[]): string | null {
  const last = events.at(-1);
  const step = last === undefined ? undefined : stepIn(last);
  if (step === undefined) return null;
  const plan = planningOf(events).plans.find((each) => each.steps.some((row) => row.id === step));
  return plan && buildStarted(events, plan.of) && wakesSince(events, plan.of, events.length - 1)
    ? plan.of
    : null;
}
