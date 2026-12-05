import type { Seeder } from "../seed/agent.ts";
import type { ChatLog } from "./log.ts";
import type { ChatEvent, Fresh } from "./types.ts";
import { takeBack } from "./undo.ts";

// Whether an event is something of the person's that a turn of the session answers: what she
// wrote, her answers to open points, her wish to decide something the session concluded, or
// her start of a part's plan or of a further round of it, or her confirmed list of a plan's detail questions. The page reads the same from the same list (web/screens/chat/view.ts).
export const startsTurn = (event: ChatEvent) =>
  event.by === "person" &&
  (event.kind === "message" ||
    event.tool === "respond" ||
    event.tool === "ask-instead" ||
    event.tool === "part-plan" ||
    event.tool === "part-again" ||
    event.tool === "run-resume" ||
    event.tool === "overturn" ||
    event.tool === "questions-confirm" ||
    event.tool === "questions-drop" ||
    event.tool === "talk-answer");

const ASKED = {
  title: (title: string) => `Asked instead: ${title}`,
  why: "The author decides this, so the session asks it as an open point.",
};

// Takes back a record the session concluded, at the person's asking, and answers with the call
// that tells the session to ask it as an open point.
export async function askInstead(seeder: Seeder, log: ChatLog, id: unknown): Promise<Fresh> {
  const replaced = new Set(
    log.events.flatMap((event) =>
      event.kind === "call" && event.tool === "add" && event.replaces ? [event.replaces] : [],
    ),
  );
  const record = log.events.find(
    (event): event is Extract<ChatEvent, { tool: "add" }> =>
      event.kind === "call" && event.tool === "add" && event.record === id,
  );
  if (record?.basis !== "inferred" || replaced.has(record.record))
    throw new Error("This record can no longer be asked as a question. Reload the page.");
  const taken = await takeBack(seeder, log, record, ASKED);
  const again = log.events.some(
    (event) => event.kind === "call" && event.tool === "ask-instead" && event.id !== taken.id,
  );
  return {
    kind: "call",
    by: "person",
    tool: "ask-instead",
    record: record.record,
    with: taken.id,
    ...(again ? { again: true } : {}),
  };
}
