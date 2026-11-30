import type { ChatEvent, PartStanding } from "../../api/chat.ts";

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
  // The parts each roadmap proposal asks the go for.
  readonly asked: ReadonlyMap<string, readonly string[]>;
  // The roadmap proposal that waits for the person's answer.
  readonly waits: string | null;
}

// The roadmap as the chat's list of calls gives it: the parts named in it, in the order the
// person last gave them, with what belongs to each, and the to-dos.
export function roadmapOf(events: readonly ChatEvent[]): Roadmap {
  const parts = new Map<string, Part>();
  let order: string[] = [];
  const todos = new Map<string, Todo>();
  const ofRecord = new Map<string, string>();
  const ofPoint = new Map<string, string>();
  const asked = new Map<string, readonly string[]>();
  const open = new Set<string>();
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
        });
        order.push(id);
        for (const record of event.records ?? []) ofRecord.set(record, id);
        for (const point of event.points ?? []) ofPoint.set(point, id);
        break;
      case "parts-withdraw":
        for (const part of event.parts) parts.delete(part);
        order = order.filter((each) => parts.has(each));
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
        asked.set(
          id,
          order.filter((each) => parts.get(each)?.state === "proposed"),
        );
        open.add(id);
        for (const part of asked.get(id) ?? [])
          change(part, {
            notes: (event.findings ?? []).flatMap((each) =>
              each.part === part ? [each.text] : [],
            ),
          });
        break;
      case "answer":
        if (!open.delete(event.proposal) || !event.accept) break;
        for (const part of asked.get(event.proposal) ?? [])
          if (parts.get(part)?.state === "proposed") change(part, { state: "on" });
        break;
      case "add": {
        const part = event.part ?? (event.replaces && ofRecord.get(event.replaces));
        if (part) ofRecord.set(event.record, part);
        break;
      }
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
  const kept = (of: Map<string, string>) => new Map([...of].filter(([, part]) => parts.has(part)));
  return {
    parts: order.flatMap((id) => parts.get(id) ?? []),
    todos: [...todos.values()],
    ofRecord: kept(ofRecord),
    ofPoint: kept(ofPoint),
    asked,
    waits: [...open].at(-1) ?? null,
  };
}
