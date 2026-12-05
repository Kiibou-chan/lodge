// A further roadmap beside the features, and a built part taken up again: the session's calls
// for both, and the person's taking up again on the roadmap or on a part's page.
import { planningOf, planOn } from "../../shared/plans.ts";
import { FEATURES } from "../../shared/roadmapCalls.ts";
import { roadmapsOf } from "../../shared/roadmaps.ts";
import { type ChatLog, threadOf } from "./log.ts";
import { partOf } from "./roadmap.ts";
import type { ChatEvent } from "./types.ts";

type Body = Readonly<Record<string, unknown>>;

const textIn = (body: Body, name: string, what: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "") throw new Error(what);
  return value.trim();
};

// Starts the next round of a built part, in the chat of its plan, whose session takes it up.
// Answers with the call it put, or a refusal.
export function partAgain(
  log: ChatLog,
  body: Body,
  by: "person" | "session",
  refusals: {
    readonly unbuilt: (name: string) => string;
    readonly off: (name: string) => string;
    readonly text: string;
  },
): ChatEvent {
  const part = partOf(log, body["part"]);
  const planning = planningOf(log.events);
  const plan = planOn(planning.plans, part.id);
  if (plan?.state !== "built") throw new Error(refusals.unbuilt(part.name));
  const placed = planning.roadmaps
    .parts(planning.roadmaps.of(part.id))
    .find((each) => each.id === part.id);
  if (placed?.state !== "on") throw new Error(refusals.off(part.name));
  const text = textIn(body, "text", refusals.text);
  return threadOf(log, part.id).put({ kind: "call", by, tool: "part-again", part: part.id, text });
}

// The roadmap a call names for a part or a roadmap proposal: one the session named with
// roadmap-new, or the features where it names none. A refusal for any other.
export function roadmapIn(log: ChatLog, body: Body, name: string): string {
  const value = body[name];
  if (value == null || value === FEATURES) return FEATURES;
  const known = roadmapsOf(log.events).list.filter((each) => each.id !== FEATURES);
  if (typeof value !== "string" || !known.some((each) => each.id === value))
    throw new Error(
      `"${name}" names a roadmap by the ID roadmap-new answered with, ${known.map((each) => `${each.id} “${each.name}”`).join(", ") || "and no other roadmap was named yet"}; leave it out for the roadmap of the features`,
    );
  return value;
}

// The session's calls for roadmaps and rounds. Answers undefined for any other tool.
export function roundCall(log: ChatLog, body: Body): unknown {
  switch (body["tool"]) {
    case "roadmap-new": {
      if (body["type"] !== "rework")
        throw new Error('roadmap-new takes "type": "rework"; the features have their roadmap');
      const planning = planningOf(log.events);
      // A rework is open while it holds the building, or while stages of it wait for the go; one
      // with no stage left on the roadmap or proposed is not.
      const open = planning.roadmaps.list.find(
        (each) =>
          each.kind === "rework" &&
          (planning.roadmapState(each.id) === "going" ||
            planning.roadmaps.parts(each.id).some((part) => part.state === "proposed")),
      );
      if (open)
        throw new Error(
          `the rework “${open.name}” (${open.id}) is not finished, and a project has one rework at a time. Name its stages with part and "roadmap": "${open.id}", or change the stages it has`,
        );
      const made = log.put({
        kind: "call",
        by: "session",
        tool: "roadmap-new",
        type: "rework",
        name: textIn(body, "name", 'roadmap-new needs "name" as text'),
        text: textIn(body, "text", 'roadmap-new needs "text" as text'),
      });
      return {
        roadmap: made.id,
        note: `name the stages with part, each with "roadmap": "${made.id}" and its contract, and propose them with propose, "operation": "roadmap", "value": "${made.id}"`,
      };
    }
    case "part-again": {
      const made = partAgain(log, body, "session", {
        unbuilt: (name) =>
          `“${name}” is not built. A part is taken up again once all of it is built; until then its own planning chat takes the change`,
        off: (name) =>
          `“${name}” is set aside, for later or dropped. A part is taken up again only while it is on the roadmap, and the author puts it back`,
        text: 'part-again needs "text": what the new round is for, in the author\'s words where they gave them',
      });
      return { id: made.id };
    }
    default:
      return undefined;
  }
}
