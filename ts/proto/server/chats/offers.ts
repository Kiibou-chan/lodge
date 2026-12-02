import type { ChatLog } from "./log.ts";
import type { ChatEvent } from "./types.ts";

type Suggested = Extract<ChatEvent, { tool: "preference-suggest" }>;
type Body = Readonly<Record<string, unknown>>;

// The working preference the session suggests, while it waits for the person: the latest
// suggestion, unless she has answered it. The page reads the same from the same list
// (web/screens/chat/view.ts).
function suggestedPreference(events: readonly ChatEvent[]): Suggested | null {
  let waits: Suggested | null = null;
  for (const event of events) {
    if (event.kind !== "call") continue;
    if (event.tool === "preference-suggest") waits = event;
    if (event.tool === "preference-answer" && event.of === waits?.id) waits = null;
  }
  return waits;
}

// The person's answer to a suggested preference: kept with her wording for all projects or for
// this one, or not kept. Answers undefined for any other operation.
export function offerAct(
  log: ChatLog,
  operation: string,
  body: Body,
  keep: ((text: string, scope: string) => Promise<unknown>) | undefined,
): Promise<unknown> | undefined {
  if (operation !== "chat-preference-answer") return undefined;
  const waits = suggestedPreference(log.events);
  if (!waits || waits.id !== body["suggestion"])
    throw new Error(
      "The session has replaced this suggestion. Reload the page to see the new one.",
    );
  const kept = body["keep"] === "all" || body["keep"] === "project" ? body["keep"] : null;
  const text = typeof body["text"] === "string" ? body["text"].trim() : "";
  if (kept !== null && text === "") throw new Error("Write the preference and try again.");
  if (kept !== null && !keep) throw new Error("This prototype keeps no preferences here.");
  const answer = () =>
    log.put({
      kind: "call",
      by: "person",
      tool: "preference-answer",
      of: waits.id,
      kept,
      ...(kept !== null ? { text } : {}),
    });
  if (kept === null || !keep) return Promise.resolve({ id: answer().id });
  return keep(text, kept === "all" ? "all" : log.project).then(() => ({ id: answer().id }));
}
