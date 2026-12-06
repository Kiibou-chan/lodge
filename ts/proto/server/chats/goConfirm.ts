// What the person does to a go the session gave a stage of a plan: she confirms it. The call
// records her confirmation and changes no gate and no approval.
import { type GoLevel, sessionGo } from "../../shared/goConfirmed.ts";
import { planningOf } from "../../shared/plans.ts";
import { type ChatLog, threadOf } from "./log.ts";

const LEVELS: readonly string[] = ["contract", "plan", "shape"];

// Records her confirmation of a go, or refuses it unless the session gave that go and it is the
// stage's current one. Answers undefined for any other operation.
export function goConfirmAct(
  log: ChatLog,
  operation: string,
  body: Readonly<Record<string, unknown>>,
): Promise<object> | undefined {
  if (operation !== "chat-go-confirm") return undefined;
  try {
    return Promise.resolve(confirm(log, body));
  } catch (error) {
    return Promise.reject(error);
  }
}

function confirm(log: ChatLog, body: Readonly<Record<string, unknown>>): object {
  const id = body["proposal"];
  const proposal = log.events.find(
    (event) => event.id === id && event.kind === "call" && event.tool === "propose",
  );
  if (!proposal || proposal.kind !== "call" || proposal.tool !== "propose")
    throw new Error(
      "This proposal is not in the chat. Reload the page and confirm the current version.",
    );
  if (!LEVELS.includes(proposal.operation))
    throw new Error("Only the contract, the steps, and the shape of the code can be confirmed.");
  const level = proposal.operation as GoLevel;
  const standing = sessionGo(log.events, planningOf(log.events), proposal.value, level);
  const given = log.events.some(
    (event) =>
      event.kind === "call" &&
      event.tool === "answer" &&
      event.proposal === proposal.id &&
      event.accept &&
      event.by === "session",
  );
  if (!given)
    throw new Error(
      "The session did not approve this one, so there is nothing to confirm. Reload the page and confirm the current version.",
    );
  if (standing?.proposal !== proposal.id)
    throw new Error(
      "A newer version has replaced this one. Reload the page and confirm the current version.",
    );
  if (standing.confirmed) return {};
  threadOf(log, proposal.thread ?? null).put({
    kind: "call",
    by: "person",
    tool: "go-confirm",
    proposal: proposal.id,
  });
  return {};
}
