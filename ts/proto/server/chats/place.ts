// Which calls a session may make in which chat: the project's chat names the parts and their
// first contracts, and each plan is worked out in its own chat.
import { planningOf, planOn, stepsOf } from "../../shared/plans.ts";
import type { ChatLog } from "./log.ts";

type Body = Readonly<Record<string, unknown>>;
const PROJECT_ONLY: readonly string[] = [
  "part",
  "part-edit",
  "part-move",
  "place",
  "share",
  "withdraw-parts",
  "suggest-name",
  "pass-back",
  "roadmap-new",
  "part-again",
  "term",
];
const PLAN_ONLY: readonly string[] = [
  "step",
  "step-edit",
  "step-drop",
  "shape",
  "decide",
  "plan-read",
  "question",
  "questions-ready",
  "talk-areas",
  "talk-settle",
  "talk-ask",
  "talk-later",
  "talk-withdraw",
  "talk-say",
  "talk-done",
  "pass-on",
];
const GATED: readonly string[] = ["contract", "plan", "shape"];

// Why a session may not make this call in the chat it is in; null where it may.
export function wrongChat(log: ChatLog, body: Body): string | null {
  const tool = String(body["tool"]);
  const { plans } = planningOf(log.events);
  const gated = tool === "propose" && GATED.includes(String(body["operation"]));
  if (log.thread === null) {
    if (PLAN_ONLY.includes(tool) || gated)
      return "a plan is worked out in its own chat, by a session of its own: say so in your reply where the author asks for it here";
    if (tool === "contract" && planOn(plans, String(body["of"])))
      return "the plan of this part was started, and its contract is now changed in the part's own planning chat";
    return null;
  }
  const own = planOn(plans, log.thread);
  if (PROJECT_ONLY.includes(tool) || (tool === "propose" && !gated))
    return "this chat plans one part: the parts of the project and its roadmap are changed in the project's chat, so pass what should change there on with pass-on";
  const row = stepsOf(plans).get(String(body["of"] ?? body["value"] ?? ""));
  const of = tool === "propose" ? body["value"] : body["of"];
  if (tool === "contract" && row?.under === log.thread && row.sub && planOn(plans, row.id))
    return "this subpart has its own planning chat, where its contract is changed";
  const mine = of === log.thread || (tool === "contract" && row?.under === log.thread && row.sub);
  if ((PLAN_ONLY.includes(tool) || tool === "contract" || gated) && of !== undefined && !mine)
    return `this chat plans “${own?.name ?? log.thread}” (${log.thread}) alone: give "${tool === "propose" ? "value" : "of"}": "${log.thread}"${tool === "contract" ? ", or the ID of a subpart that this plan names" : ""}`;
  return null;
}
