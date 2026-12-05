// The roadmaps of a project as its chat's list gives them: the roadmap of its features, which
// every project has, and each rework the session named beside it, with the parts of each and
// whether a rework holds the building of the features. The server and the page both read them
// from here.
import type { Listed } from "./planCalls.ts";
import { FEATURES, type RoadmapKind } from "./roadmapCalls.ts";
import { visible } from "./takeback.ts";

export interface RoadmapInfo {
  readonly id: string;
  readonly kind: RoadmapKind;
  // Empty for the roadmap of the features.
  readonly name: string;
  readonly text: string;
}
// proposed: named, before the author's go. on, later, dropped: as she set it.
type Standing = "proposed" | "on" | "later" | "dropped";
interface Placed {
  readonly id: string;
  readonly roadmap: string;
  readonly state: Standing;
}
export interface Roadmaps {
  // The roadmap of the features first, then each rework in the order the session named them.
  readonly list: readonly RoadmapInfo[];
  // The roadmap a part is on.
  readonly of: (part: string) => string;
  // The parts of a roadmap that were not withdrawn, with how each stands.
  readonly parts: (roadmap: string) => readonly Placed[];
}
// draft: none of its parts has the author's go yet. going: some of its parts have the go and
// are not all built. done: every part with the go is built.
export type RoadmapState = "draft" | "going" | "done";

type Event = Listed & Readonly<Record<string, unknown>>;
export const FEATURE_ROADMAP: RoadmapInfo = { id: FEATURES, kind: "features", name: "", text: "" };
// The roadmap a part or a roadmap proposal names; none names the features.
const named = (event: Event) =>
  typeof event["roadmap"] === "string" ? event["roadmap"] : FEATURES;

export function roadmapsOf(events: readonly Listed[]): Roadmaps {
  const list: RoadmapInfo[] = [FEATURE_ROADMAP];
  const parts = new Map<string, Placed>();
  // The roadmap each roadmap proposal asks the go for, and the proposals that wait.
  const asked = new Map<string, string>();
  const open = new Set<string>();
  const set = (id: string, state: Standing) => {
    const part = parts.get(id);
    if (part) parts.set(id, { ...part, state });
  };
  for (const each of visible(events)) {
    if (each.kind !== "call") continue;
    const event = each as Event;
    switch (event.tool) {
      case "roadmap-new":
        list.push({
          id: event.id,
          kind: "rework",
          name: String(event["name"]),
          text: String(event["text"]),
        });
        break;
      case "part":
        parts.set(event.id, {
          id: event.id,
          roadmap: named(event),
          state: event.by === "person" ? "on" : "proposed",
        });
        break;
      case "parts-withdraw":
        for (const id of event["parts"] as readonly string[]) parts.delete(id);
        break;
      case "part-set":
        set(String(event["part"]), event["state"] as Standing);
        break;
      case "propose":
        if (event["operation"] !== "roadmap") break;
        asked.set(event.id, String(event["value"] ?? FEATURES));
        open.add(event.id);
        break;
      // The go is for the parts of its roadmap as they are proposed when it is given.
      case "answer": {
        const proposal = String(event["proposal"]);
        const roadmap = asked.get(proposal);
        if (!open.delete(proposal) || roadmap === undefined || event["accept"] !== true) break;
        for (const part of parts.values())
          if (part.roadmap === roadmap && part.state === "proposed") set(part.id, "on");
        break;
      }
      case "reopen":
        for (const id of event["parts"] as readonly string[]) set(id, "proposed");
        open.add(String(event["proposal"]));
        break;
      default:
    }
  }
  return {
    list,
    of: (part) => parts.get(part)?.roadmap ?? FEATURES,
    parts: (roadmap) => [...parts.values()].filter((part) => part.roadmap === roadmap),
  };
}

// How far a roadmap is. A part that the author set aside for later keeps a rework going; a
// dropped one does not count. `built` says whether a part is built in the round it is in.
export function roadmapState(
  roadmaps: Roadmaps,
  built: (part: string) => boolean,
  roadmap: string,
): RoadmapState {
  const going = roadmaps
    .parts(roadmap)
    .filter((part) => part.state === "on" || part.state === "later");
  if (going.length === 0) return "draft";
  return going.every((part) => built(part.id)) ? "done" : "going";
}

// The rework that holds building on the roadmap of the features: one whose stages have the
// author's go and are not all built. Null where none does.
export const reworkGoing = (
  roadmaps: Roadmaps,
  built: (part: string) => boolean,
): RoadmapInfo | null =>
  roadmaps.list.find(
    (each) => each.kind === "rework" && roadmapState(roadmaps, built, each.id) === "going",
  ) ?? null;
