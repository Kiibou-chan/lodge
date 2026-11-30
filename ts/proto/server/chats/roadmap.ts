import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import type { ChatEvent, PartStanding } from "./types.ts";

type Body = Readonly<Record<string, unknown>>;
type Part = Extract<ChatEvent, { tool: "part" }>;
const STANDINGS: readonly string[] = ["on", "later", "dropped"] satisfies PartStanding[];

const callsOf = <T extends string>(log: ChatLog, tool: T) =>
  log.events.filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
// The part of a chat with this ID, or a refusal.
export function partOf(log: ChatLog, id: unknown): Part {
  const part = callsOf(log, "part").find((each) => each.id === id);
  if (!part) throw new Error(`There is no part ${String(id)} in this project. Reload the page.`);
  return part;
}
// The plan that was created for a part, with the part it was created for.
export const planned = (log: ChatLog, task: string) => {
  const made = callsOf(log, "part-plan").find((each) => each.task === task);
  return made ? partOf(log, made.part) : null;
};
// The records of the chat that belong to a part: those added to it, and earlier ones the part
// took in when it was named.
export function recordsOf(log: ChatLog, part: Part) {
  const added = callsOf(log, "add");
  const replaced = new Set(added.map((each) => each.replaces));
  return added.filter(
    (each) =>
      !replaced.has(each.record) && (each.part === part.id || part.records?.includes(each.record)),
  );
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
          log.put({ ...call, tool: "part-plan", part: part.id, task: id });
          return { task: id };
        });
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
