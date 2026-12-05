import { LEVELS, type Level } from "../../shared/planCalls.ts";
import { visible } from "../../shared/takeback.ts";
import type { Seeder } from "../seed/agent.ts";
import { standingHeld } from "./entries.ts";
import type { ChatLog } from "./log.ts";
import { suggestedName } from "./naming.ts";
import { openPoints, waitingPoints } from "./points.ts";
import { standing } from "./standing.ts";
import type { ChatEvent, PartStanding } from "./types.ts";

type Body = Readonly<Record<string, unknown>>;
type Part = Extract<ChatEvent, { tool: "part" }>;
const STANDINGS: readonly string[] = ["on", "later", "dropped"] satisfies PartStanding[];

const callsOf = <T extends string>(log: ChatLog, tool: T) =>
  visible(log.events).filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
// The part of a chat with this ID, or a refusal.
export function partOf(log: ChatLog, id: unknown): Part {
  const part = standing(log).parts.find((each) => each.id === id);
  if (!part)
    throw new Error(
      `There is no part ${String(id)} in this project. Name a part by an ID that chat-parts lists.`,
    );
  return part;
}
// The records and open points of a chat among these IDs, or a refusal.
function itemsOf(log: ChatLog, ids: unknown): readonly string[] {
  const known = new Set([
    ...standingHeld(log.events).map((held) => held.key),
    ...callsOf(log, "open-point").map((each) => each.id),
  ]);
  if (!Array.isArray(ids) || ids.length === 0 || ids.some((id) => !known.has(id)))
    throw new Error("This record or open point is no longer in the chat. Reload the page.");
  return ids as string[];
}
// The plan that was created for a part, with the part it was created for.
export const planned = (log: ChatLog, task: string) => {
  const made = callsOf(log, "part-plan").find((each) => each.task === task);
  return made ? partOf(log, made.part) : null;
};
// What a part holds of the chat's standing records, entry by entry, each with the other parts
// it belongs to as well. `ref` is what shows it: the record, or the entry of a record with several.
export function recordsOf(log: ChatLog, part: Part) {
  const { ofRecord, alsoOf } = standing(log);
  return standingHeld(log.events).flatMap(({ key, record, title }) => {
    const all = [ofRecord.get(key) ?? "", ...(alsoOf.get(key) ?? [])];
    return all.includes(part.id)
      ? [{ record, ref: key, title, also: all.filter((id) => id !== "" && id !== part.id) }]
      : [];
  });
}

// The open points of a part, which its plan has to settle.
export function pointsOf(log: ChatLog, part: Part) {
  const { ofPoint } = standing(log);
  return openPoints(log.events).filter((each) => ofPoint.get(each.id) === part.id);
}

// What the person does on the roadmap. Each is kept as a call in the chat's list, so that the
// session reads it at its next turn and a rewind takes it back. Answers undefined for any other
// operation.
export function roadmapAct(
  log: ChatLog,
  seeder: Seeder | undefined,
  operation: string,
  body: Body,
): Promise<unknown> | undefined {
  const call = { kind: "call", by: "person" } as const;
  const text = (name: string, what: string) => {
    const value = body[name];
    if (typeof value !== "string" || value.trim() === "")
      throw new Error(`Write ${what} and try again.`);
    return value.trim();
  };
  // The part a to-do is tagged with, where it has one.
  const tag = () => (body["part"] == null ? {} : { part: partOf(log, body["part"]).id });
  const done = (event: ChatEvent) => Promise.resolve({ id: event.id });
  switch (operation) {
    case "chat-part-add":
      return done(
        log.put({
          ...call,
          tool: "part",
          name: text("name", "the part's name"),
          text: typeof body["text"] === "string" ? body["text"].trim() : "",
          ...(body["mock"] === true ? { mock: true } : {}),
        }),
      );
    case "chat-part-edit":
      return done(
        log.put({
          ...call,
          tool: "part-edit",
          part: partOf(log, body["part"]).id,
          name: text("name", "the part's name"),
          text: typeof body["text"] === "string" ? body["text"].trim() : "",
          mock: body["mock"] === true,
        }),
      );
    case "chat-place":
      return done(
        log.put({
          ...call,
          tool: "place",
          items: itemsOf(log, body["items"]),
          part: body["part"] == null ? null : partOf(log, body["part"]).id,
        }),
      );
    case "chat-part-move": {
      const before = body["before"] == null ? null : partOf(log, body["before"]).id;
      return done(
        log.put({ ...call, tool: "part-move", part: partOf(log, body["part"]).id, before }),
      );
    }
    case "chat-part-set": {
      const state = body["state"] as PartStanding;
      if (!STANDINGS.includes(state))
        throw new Error("This part cannot be moved that way. Reload the page.");
      return done(
        log.put({ ...call, tool: "part-set", part: partOf(log, body["part"]).id, state }),
      );
    }
    case "chat-part-plan": {
      const part = partOf(log, body["part"]);
      if (callsOf(log, "part-plan").some((each) => each.part === part.id))
        throw new Error("This part already has a plan. Reload the page.");
      if (!seeder)
        throw new Error(
          "This prototype cannot create a plan in this project. Create it in a new project instead.",
        );
      return seeder
        .agent("task-new", {
          title: part.name,
          text: part.text || part.name,
          kind: "plan",
          assignee: seeder.w.person,
        })
        .then((task) => {
          const id = task["id"] as string;
          // A part planned again after its planning was taken back starts a chat of its own.
          log.threads.get(part.id)?.splice(0);
          log.put({ ...call, tool: "part-plan", part: part.id, task: id });
          return { task: id };
        });
    }
    // Where the session waits for her: in one part's planning, or in every part's.
    case "chat-waits": {
      const at = body["at"];
      if (!Array.isArray(at) || at.some((level) => !LEVELS.includes(level as Level)))
        throw new Error("This choice could not be read. Reload the page.");
      return done(
        log.put({
          ...call,
          tool: "waits",
          ...(body["part"] == null ? {} : { part: partOf(log, body["part"]).id }),
          levels: LEVELS.filter((level) => at.includes(level)),
        }),
      );
    }
    case "chat-run-pause":
      return done(log.put({ ...call, tool: "run-pause", part: partOf(log, body["part"]).id }));
    case "chat-name-dismiss": {
      const waits = suggestedName(log.events);
      if (!waits || waits.id !== body["suggestion"])
        throw new Error(
          "The session has replaced this suggestion. Reload the page to see the new one.",
        );
      return done(log.put({ ...call, tool: "name-dismiss", of: waits.id }));
    }
    case "chat-point-now": {
      const point = waitingPoints(log.events).find((each) => each.id === body["point"]);
      if (!point) throw new Error("This point is no longer left for later. Reload the page.");
      return done(log.put({ ...call, tool: "point-now", point: point.id }));
    }
    case "chat-todo-add":
      return done(log.put({ ...call, tool: "todo", text: text("text", "the to-do"), ...tag() }));
    case "chat-todo-done": {
      const todo = callsOf(log, "todo").find((each) => each.id === body["todo"]);
      if (!todo) throw new Error("This to-do is no longer there. Reload the page.");
      return done(
        log.put({ ...call, tool: "todo-done", todo: todo.id, done: body["done"] === true }),
      );
    }
    default:
      return undefined;
  }
}
