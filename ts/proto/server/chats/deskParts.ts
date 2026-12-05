import { takenBackIn } from "../../shared/takeback.ts";
import type { ChatLog } from "./log.ts";
import type { ChatEvent } from "./types.ts";

// A name as a project's default name carries it.
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "");
// The local date, as a new project's default name carries it.
export const today = () => new Date().toLocaleDateString("sv");

// The calls of one tool in a chat, in order.
export const calls = <T extends string>(log: ChatLog, tool: T) =>
  log.events.filter(
    (event): event is Extract<ChatEvent, { tool: T }> =>
      event.kind === "call" && event.tool === tool,
  );
// The proposals of a chat that nothing answered, withdrew, or took back.
export const unanswered = (log: ChatLog) => {
  // A proposal that was taken back waits for nothing.
  const answered = new Set<string>(takenBackIn(log.events).hidden);
  for (const event of log.events) {
    if (event.kind !== "call") continue;
    if (event.tool === "answer" || event.tool === "retract") answered.add(event.proposal);
    if (event.tool === "reopen") answered.delete(event.proposal);
  }
  return calls(log, "propose").filter((proposal) => !answered.has(proposal.id));
};
