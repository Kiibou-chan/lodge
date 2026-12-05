import { FEATURES } from "../../shared/roadmapCalls.ts";
import { heldOf } from "./entries.ts";
import type { ChatLog } from "./log.ts";
import type { ChatEvent, PartStanding } from "./types.ts";

type Named = Extract<ChatEvent, { tool: "part" }>;
// The roadmap a part is on; a part that names none is on the roadmap of the features.
export const roadmapOf = (part: Pick<Named, "roadmap">) => part.roadmap ?? FEATURES;
// A part with how it stands: proposed until the person's go puts it on the roadmap.
type StandingPart = Named & { readonly state: "proposed" | PartStanding };
export interface Standing {
  // The parts that were not withdrawn, in the roadmap's order.
  readonly parts: readonly StandingPart[];
  // The part each record and each open point of the chat belongs to.
  readonly ofRecord: ReadonlyMap<string, string>;
  readonly ofPoint: ReadonlyMap<string, string>;
  // The further parts a record belongs to, beside the one that holds it.
  readonly alsoOf: ReadonlyMap<string, readonly string[]>;
  // The parts the newest waiting roadmap proposal asks the go for; empty where none waits.
  readonly asked: readonly string[];
  // The parts each waiting roadmap proposal asks the go for, by the proposal's ID.
  readonly askedBy: ReadonlyMap<string, readonly string[]>;
}

// The roadmap as the chat's list of calls gives it. The page reads the same from the same list
// (web/screens/chat/parts.ts).
export function standing(log: Pick<ChatLog, "events">): Standing {
  const parts = new Map<string, StandingPart>();
  let order: string[] = [];
  const ofRecord = new Map<string, string>();
  const ofPoint = new Map<string, string>();
  const alsoOf = new Map<string, readonly string[]>();
  // What each entry is held as: its record's ID, or its own where the record has several.
  const heldAs = new Map<string, string>();
  const share = (record: string, part: string) => {
    const also = alsoOf.get(record) ?? [];
    if (ofRecord.get(record) !== part && !also.includes(part)) alsoOf.set(record, [...also, part]);
  };
  // A record is held by one part, which is none of its further ones.
  const hold = (record: string, part: string) => {
    ofRecord.set(record, part);
    alsoOf.set(
      record,
      (alsoOf.get(record) ?? []).filter((each) => each !== part),
    );
  };
  // The roadmap proposals that wait for the person's answer, each with the roadmap it is of.
  const asked = new Map<string, string>();
  const proposed = (roadmap?: string) =>
    order.filter((id) => {
      const part = parts.get(id);
      return part?.state === "proposed" && (roadmap === undefined || roadmapOf(part) === roadmap);
    });
  const change = (id: string, how: Partial<StandingPart>) => {
    const part = parts.get(id);
    if (part) parts.set(id, { ...part, ...how });
  };
  const set = (id: string, state: StandingPart["state"]) => change(id, { state });
  const records = new Set<string>();
  for (const event of log.events) {
    if (event.kind !== "call") continue;
    switch (event.tool) {
      case "part":
        parts.set(event.id, { ...event, state: event.by === "person" ? "on" : "proposed" });
        order.push(event.id);
        for (const record of event.records ?? []) hold(record, event.id);
        for (const point of event.points ?? []) ofPoint.set(point, event.id);
        for (const record of event.shared ?? []) share(record, event.id);
        break;
      case "parts-withdraw":
        for (const id of event.parts) parts.delete(id);
        order = order.filter((id) => parts.has(id));
        break;
      case "part-edit": {
        const { name, text, mock, needs } = event;
        change(event.part, {
          ...(name !== undefined ? { name } : {}),
          ...(text !== undefined ? { text } : {}),
          ...(mock !== undefined ? { mock } : {}),
          ...(needs !== undefined ? { needs } : {}),
        });
        break;
      }
      case "place":
        for (const item of event.items) {
          if (!records.has(item)) {
            if (event.part === null) ofPoint.delete(item);
            else ofPoint.set(item, event.part);
          } else if (event.part === null) {
            ofRecord.delete(item);
            alsoOf.delete(item);
          } else hold(item, event.part);
        }
        break;
      case "share":
        share(event.record, event.part);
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
        if (event.operation === "roadmap") asked.set(event.id, event.value);
        break;
      // The go is for the parts of its roadmap as they are proposed when it is given.
      case "answer": {
        const roadmap = asked.get(event.proposal);
        if (asked.delete(event.proposal) && event.accept)
          for (const id of proposed(roadmap)) set(id, "on");
        break;
      }
      case "reopen": {
        for (const id of event.parts) set(id, "proposed");
        const part = parts.get(event.parts[0] ?? "");
        asked.set(event.proposal, part ? roadmapOf(part) : FEATURES);
        break;
      }
      // A record that corrects an earlier one stays in the earlier one's part.
      // An entry stays in its part when a later record corrects it, whatever holds it then.
      case "add":
        for (const held of heldOf(event)) {
          records.add(held.key);
          const before = heldAs.get(held.entry);
          heldAs.set(held.entry, held.key);
          const part = held.part ?? (before === undefined ? undefined : ofRecord.get(before));
          const also = (before === undefined ? undefined : alsoOf.get(before)) ?? [];
          if (before !== undefined && before !== held.key) {
            ofRecord.delete(before);
            alsoOf.delete(before);
          }
          if (part !== undefined) hold(held.key, part);
          for (const each of also) share(held.key, each);
        }
        // What a record folds in leaves its parts, and the record joins them.
        for (const folded of event.merges ?? []) {
          const from = [ofRecord.get(folded) ?? "", ...(alsoOf.get(folded) ?? [])];
          ofRecord.delete(folded);
          alsoOf.delete(folded);
          for (const each of from.filter(Boolean))
            if (ofRecord.has(event.record)) share(event.record, each);
            else hold(event.record, each);
        }
        break;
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
    alsoOf: new Map(
      [...alsoOf].map(([record, also]) => [record, also.filter((part) => parts.has(part))]),
    ),
    asked: asked.size > 0 ? proposed([...asked.values()].at(-1)) : [],
    askedBy: new Map([...asked].map(([proposal, roadmap]) => [proposal, proposed(roadmap)])),
  };
}
