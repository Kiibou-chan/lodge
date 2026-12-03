import { planningOf, planOn } from "../../shared/plans.ts";
import { startsTurn } from "./instead.ts";
import { askedIn, askedNow } from "./points.ts";
import type { ChatEvent } from "./types.ts";

type Events = readonly ChatEvent[];
const WORKING = "The session is still working.";

// The records the running turn has written so far: those added since the person last wrote or
// answered. The session may yet replace one. The page reads the same from the same list
// (web/screens/chat/view.ts).
function ofTurn(events: Events): ReadonlySet<string> {
  const own = events.findLastIndex(startsTurn);
  return new Set(
    events
      .slice(own + 1)
      .flatMap((event) => (event.kind === "call" && event.tool === "add" ? [event.record] : [])),
  );
}

// Why the person cannot do this in a chat yet, as the page shows it; null where she can. What a
// running turn wrote is not final, and a roadmap is not set up while an answer could change it.
export function notYet(
  events: Events,
  working: boolean,
  operation: string,
  body: Readonly<Record<string, unknown>>,
): string | null {
  if (working && operation === "chat-respond")
    return `${WORKING} Answer the open points when its turn has finished.`;
  if (working && operation === "chat-act")
    return `${WORKING} Answer the proposal when its turn has finished.`;
  if (working && operation === "chat-ask-instead")
    return `${WORKING} Press “Ask me instead” again when its turn has finished.`;
  if (working && (operation === "chat-question-sort" || operation === "chat-questions-confirm"))
    return `${WORKING} Sort the questions when its turn has finished.`;
  if (working && operation === "confirm") {
    const written = ofTurn(events);
    if ((body["ids"] as readonly string[]).some((id) => written.has(id)))
      return `${WORKING} Confirm the record when its turn has finished.`;
  }
  // A contract is accepted once the points asked for its part are answered.
  const contract = events.find(
    (event) =>
      event.kind === "call" &&
      event.tool === "propose" &&
      event.id === body["item"] &&
      event.operation === "contract",
  );
  if (operation === "chat-act" && body["accept"] === true && contract) {
    const value = contract.kind === "call" && contract.tool === "propose" ? contract.value : "";
    const plan = planOn(planningOf(events).plans, value);
    if (plan && askedIn({ events }, plan).length > 0)
      return "The contract was not accepted because open points remain in this chat. Answer them first, since the answers may change the contract.";
  }
  const roadmap = events.some(
    (event) =>
      event.kind === "call" &&
      event.tool === "propose" &&
      event.id === body["item"] &&
      event.operation === "roadmap",
  );
  if (operation === "chat-act" && body["accept"] === true && roadmap && askedNow(events).length > 0)
    return "Answer the open points first: the answers may change the parts.";
  return null;
}
