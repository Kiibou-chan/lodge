// How a lane and its bars are named, and the lane a hold points at.
import { type Bar, type LaneState, laneKey } from "../../shared/lanes.ts";
import type { Hold, Planning } from "../../shared/plans.ts";

export const quoted = (text: string) => `“${text}”`;

// The lane a hold points at: the builder of what has to be built, or the planning of what has
// to be promised or shaped.
export const holdLane = (project: string, planning: Planning, hold: Hold) => {
  const part = planning.plans.find((plan) => plan.steps.some((step) => step.id === hold.on));
  return hold.of === "built"
    ? laneKey(project, "building", part?.part ?? hold.on)
    : laneKey(project, "planning", hold.on);
};
export const holdWords = (hold: Hold) =>
  hold.of === "built"
    ? `Waits for ${quoted(hold.name)} to be built`
    : hold.of === "shape"
      ? `Waits for the shape of the code of ${quoted(hold.name)}`
      : `Waits for the contract of ${quoted(hold.name)}`;

export function stateOf(bars: readonly Bar[], idle: string): LaneState {
  const open = bars.filter((bar) => bar.to === null);
  const working = open.find((bar) => bar.kind === "work");
  if (working) return { kind: "working", text: working.text };
  const author = open.find((bar) => bar.kind === "author");
  if (author) return { kind: "author", text: `Waits for you: ${author.text}` };
  const session = open.find((bar) => bar.kind === "session");
  if (session) return { kind: "session", text: session.text };
  return { kind: "idle", text: idle };
}

