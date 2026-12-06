// Which calls a session may make in which chat: the project's chat names the parts and their
// first contracts, and each plan is worked out in its own chat.
import { isBuildThread } from "../../shared/building.ts";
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
  "plan-shape",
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
// The coordinator's tools, which only the chat of a plan's build has.
export const BUILD_ONLY: readonly string[] = [
  "build-steps",
  "build-step",
  "build-answer",
  "build-accept",
  "build-pass",
];
// What a build chat leaves to the others: it asks her with talk-ask and records with add.
export const NOT_IN_BUILD: readonly string[] = [
  ...PROJECT_ONLY,
  ...PLAN_ONLY.filter((tool) => tool !== "talk-ask"),
  "propose",
  "contract",
  "open-point",
  "discuss",
  "settle-point",
  "withdraw-proposal",
  "todo",
];

// Why a session may not make this call in the chat it is in; null where it may.
export function wrongChat(log: ChatLog, body: Body): string | null {
  const tool = String(body["tool"]);
  if (isBuildThread(log.thread))
    return NOT_IN_BUILD.includes(tool)
      ? "This is the build chat of one plan. Use it to start builders, answer them, and ask the author; planning and the project's parts are done in their own chats."
      : null;
  if (BUILD_ONLY.includes(tool))
    return "This tool works only in the build chat of an approved plan. Ask the author to open that chat.";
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
