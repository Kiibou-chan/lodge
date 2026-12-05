// The one call of a talk that the coordinator of a plan's build has: a question for the author,
// kept in the build chat's own list under the chat's thread, where her answer is put too.
import type { ChatLog } from "../chats/log.ts";
import { waysIn } from "./ways.ts";

type Body = Readonly<Record<string, unknown>>;
const text = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`talk-ask needs "${name}" as text`);
  return value.trim();
};

export function buildAsk(log: ChatLog, body: Body) {
  if (body["tool"] !== "talk-ask" || log.thread === null)
    throw new Error(
      "the build chat only asks the author with talk-ask: everything else of a talk is planning's",
    );
  const given = waysIn(body);
  const made = log.put({
    kind: "call",
    by: "session",
    tool: "talk-ask",
    of: log.thread,
    task: "build",
    key: text(body, "key"),
    area: text(body, "area"),
    text: text(body, "text"),
    would: given?.would ?? text(body, "would"),
    ...(given === null ? {} : { ways: given.ways, assumed: given.assumed }),
  });
  return { id: made.id };
}
