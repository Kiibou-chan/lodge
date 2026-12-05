import { FEATURES } from "../../../shared/roadmapCalls.ts";
import { type Roadmaps, roadmapsOf } from "../../../shared/roadmaps.ts";
import type { ChatEvent, PartStanding } from "../../api/chat.ts";
import { heldOf } from "./entries.ts";

// One part of the project, as the roadmap lists it.
export interface Part {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  // Whether the part has a face, so that its plan starts at a mock.
  readonly mock: boolean;
  // proposed: named by the session, and not on the roadmap before the person's go.
  readonly state: "proposed" | PartStanding;
  // The plan created for it.
  readonly task: string | null;
  // What a check found about it when the session proposed it.
  readonly notes: readonly string[];
  // The roadmap it is on, by the roadmap's ID; the features where it is empty.
  readonly roadmap: string;
}
export interface Todo {
  readonly id: string;
  readonly text: string;
  readonly part: string | null;
  readonly done: boolean;
}
export interface Roadmap {
  // Every part in the order the roadmap gives them, whatever its state.
  readonly parts: readonly Part[];
  readonly todos: readonly Todo[];
  // The part each record and each open point of the chat belongs to.
  readonly ofRecord: ReadonlyMap<string, string>;
  readonly ofPoint: ReadonlyMap<string, string>;
  // The further parts a record belongs to, beside the one that holds it.
  readonly alsoOf: ReadonlyMap<string, readonly string[]>;
  // The parts each roadmap proposal asks the go for: as they stand while it waits, and as they
  // stood when it was answered.
  readonly asked: ReadonlyMap<string, readonly string[]>;
  // The roadmap proposal that waits for the person's answer, and the roadmap it is of.
  readonly waits: string | null;
  readonly waitsOn: string;
  // The project's roadmaps: the features, and each rework beside them.
  readonly roadmaps: Roadmaps;
}

// The roadmap as the chat's list of calls gives it: the parts named in it, in the order the
// person last gave them, with what belongs to each, and the to-dos.
export function roadmapOf(events: readonly ChatEvent[]): Roadmap {
  const parts = new Map<string, Part>();
  let order: string[] = [];
  const todos = new Map<string, Todo>();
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
  const asked = new Map<string, readonly string[]>();
  // The roadmap proposals that wait, each with the roadmap it is of.
  const open = new Map<string, string>();
  const records = new Set<string>();
  const proposed = (roadmap?: string) =>
    order.filter((each) => {
      const part = parts.get(each);
      return part?.state === "proposed" && (roadmap === undefined || part.roadmap === roadmap);
    });
  const change = (id: string, how: Partial<Part>) => {
    const part = parts.get(id);
    if (part) parts.set(id, { ...part, ...how });
  };
  for (const event of events) {
    if (event.kind !== "call") continue;
    const { id } = event;
    switch (event.tool) {
      case "part":
        parts.set(id, {
          id,
          name: event.name,
          text: event.text,
          mock: event.mock === true,
          state: event.by === "person" ? "on" : "proposed",
          task: null,
          notes: [],
          roadmap: event.roadmap ?? FEATURES,
        });
        order.push(id);
        // What a part takes from another outdates what a check found about that one.
        for (const record of event.records ?? []) {
          change(ofRecord.get(record) ?? "", { notes: [] });
          hold(record, id);
        }
        for (const record of event.shared ?? []) share(record, id);
        for (const point of event.points ?? []) {
          change(ofPoint.get(point) ?? "", { notes: [] });
          ofPoint.set(point, id);
        }
        break;
      case "parts-withdraw":
        for (const part of event.parts) parts.delete(part);
        order = order.filter((each) => parts.has(each));
        break;
      // A change to a part outdates what a check found about it.
      case "part-edit": {
        const { name, text, mock } = event;
        change(event.part, {
          ...(name !== undefined ? { name } : {}),
          ...(text !== undefined ? { text } : {}),
          ...(mock !== undefined ? { mock } : {}),
          notes: [],
        });
        break;
      }
      case "place":
        for (const item of event.items) {
          const record = records.has(item);
          change((record ? ofRecord : ofPoint).get(item) ?? "", { notes: [] });
          if (!record) {
            if (event.part === null) ofPoint.delete(item);
            else ofPoint.set(item, event.part);
          } else if (event.part === null) {
            ofRecord.delete(item);
            alsoOf.delete(item);
          } else hold(item, event.part);
        }
        if (event.part !== null) change(event.part, { notes: [] });
        break;
      case "share":
        for (const each of [ofRecord.get(event.record) ?? "", event.part])
          change(each, { notes: [] });
        share(event.record, event.part);
        break;
      case "part-move": {
        order = order.filter((each) => each !== event.part);
        const at = event.before === null ? -1 : order.indexOf(event.before);
        order.splice(at < 0 ? order.length : at, 0, event.part);
        break;
      }
      case "part-set":
        change(event.part, { state: event.state });
        break;
      case "part-plan":
        change(event.part, { task: event.task });
        break;
      case "propose":
        if (event.operation !== "roadmap") break;
        open.set(id, event.value ?? FEATURES);
        asked.set(id, proposed(event.value));
        for (const part of proposed(event.value))
          change(part, {
            notes: (event.findings ?? []).flatMap((each) =>
              each.part === part ? [each.text] : [],
            ),
          });
        break;
      // A check the person asked for replaces what the proposal's own check found.
      case "check":
        if (event.of !== "roadmap" || event.about === "") break;
        for (const part of proposed(open.get(event.about)))
          change(part, {
            notes: event.findings.flatMap((each) => (each.part === part ? [each.text] : [])),
          });
        break;
      case "answer": {
        // The go is for the parts of its roadmap as they are proposed when it is given.
        const roadmap = open.get(event.proposal);
        if (!open.delete(event.proposal)) break;
        asked.set(event.proposal, proposed(roadmap));
        if (event.accept) for (const part of proposed(roadmap)) change(part, { state: "on" });
        break;
      }
      case "reopen":
        for (const part of event.parts) change(part, { state: "proposed" });
        open.set(event.proposal, parts.get(event.parts[0] ?? "")?.roadmap ?? FEATURES);
        break;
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
        if (event.part) ofPoint.set(id, event.part);
        break;
      case "todo":
        todos.set(id, { id, text: event.text, part: event.part ?? null, done: false });
        break;
      case "todo-done": {
        const todo = todos.get(event.todo);
        if (todo) todos.set(todo.id, { ...todo, done: event.done });
        break;
      }
      default:
    }
  }
  for (const [id, roadmap] of open) asked.set(id, proposed(roadmap));
  const waits = [...open].at(-1);
  const kept = (of: Map<string, string>) => new Map([...of].filter(([, part]) => parts.has(part)));
  return {
    parts: order.flatMap((id) => parts.get(id) ?? []),
    todos: [...todos.values()],
    ofRecord: kept(ofRecord),
    ofPoint: kept(ofPoint),
    alsoOf: new Map(
      [...alsoOf].map(([record, also]) => [record, also.filter((part) => parts.has(part))]),
    ),
    asked,
    waits: waits?.[0] ?? null,
    waitsOn: waits?.[1] ?? FEATURES,
    roadmaps: roadmapsOf(events),
  };
}
