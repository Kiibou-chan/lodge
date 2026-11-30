import type { ChatLog } from "./log.ts";
import type { ChatEvent, PartStanding } from "./types.ts";

type Named = Extract<ChatEvent, { tool: "part" }>;
// A part with how it stands: proposed until the person's go puts it on the roadmap.
type StandingPart = Named & { readonly state: "proposed" | PartStanding };
export interface Standing {
  // The parts that were not withdrawn, in the roadmap's order.
  readonly parts: readonly StandingPart[];
  // The part each record and each open point of the chat belongs to.
  readonly ofRecord: ReadonlyMap<string, string>;
  readonly ofPoint: ReadonlyMap<string, string>;
  // The parts the waiting roadmap proposal asks the go for; empty where none waits.
  readonly asked: readonly string[];
}

// The roadmap as the chat's list of calls gives it. The page reads the same from the same list
// (web/screens/chat/parts.ts).
export function standing(log: ChatLog): Standing {
  const parts = new Map<string, StandingPart>();
  let order: string[] = [];
  const ofRecord = new Map<string, string>();
  const ofPoint = new Map<string, string>();
  const asked = new Map<string, readonly string[]>();
  const proposed = () => order.filter((id) => parts.get(id)?.state === "proposed");
  const set = (id: string, state: StandingPart["state"]) => {
    const part = parts.get(id);
    if (part) parts.set(id, { ...part, state });
  };
  for (const event of log.events) {
    if (event.kind !== "call") continue;
    switch (event.tool) {
      case "part":
        parts.set(event.id, { ...event, state: event.by === "person" ? "on" : "proposed" });
        order.push(event.id);
        for (const record of event.records ?? []) ofRecord.set(record, event.id);
        for (const point of event.points ?? []) ofPoint.set(point, event.id);
        break;
      case "parts-withdraw":
        for (const id of event.parts) parts.delete(id);
        order = order.filter((id) => parts.has(id));
        break;
      case "part-move": {
        order = order.filter((id) => id !== event.part);
        const at = event.before === null ? -1 : order.indexOf(event.before);
        order.splice(at < 0 ? order.length : at, 0, event.part);
        break;
      }
      case "part-set":
        set(event.part, event.state);
        break;
      case "propose":
        if (event.operation === "roadmap") asked.set(event.id, proposed());
        break;
      case "answer":
        if (event.accept) for (const id of asked.get(event.proposal) ?? []) set(id, "on");
        asked.delete(event.proposal);
        break;
      // A record that corrects an earlier one stays in the earlier one's part.
      case "add": {
        const part = event.part ?? (event.replaces && ofRecord.get(event.replaces));
        if (part) ofRecord.set(event.record, part);
        break;
      }
      case "open-point":
        if (event.part) ofPoint.set(event.id, event.part);
        break;
      default:
    }
  }
  const kept = (of: Map<string, string>) => new Map([...of].filter(([, part]) => parts.has(part)));
  return {
    parts: order.flatMap((id) => parts.get(id) ?? []),
    ofRecord: kept(ofRecord),
    ofPoint: kept(ofPoint),
    asked: [...asked.values()].at(-1) ?? [],
  };
}
