// The author's change of what a part or a row needs of another: its kind, as the page offers it.
import { NEEDS_OF, type NeedOf } from "../../shared/planCalls.ts";
import { planningOf, stepsOf } from "../../shared/plans.ts";
import type { ChatLog } from "./log.ts";
import { standing } from "./standing.ts";

type Body = Readonly<Record<string, unknown>>;

// Puts the changed needs of a part or a row into `at`, the chat it is planned in, and answers
// undefined for any other operation.
export function needKindAct(
  at: ChatLog,
  operation: string,
  body: Body,
): Promise<unknown> | undefined {
  if (operation !== "chat-need-kind") return undefined;
  const of = String(body["of"]);
  const on = String(body["on"]);
  const kind = body["kind"] as NeedOf;
  if (!NEEDS_OF.includes(kind)) throw new Error("This kind of need is not known. Reload the page.");
  const part = standing(at).parts.find((each) => each.id === of);
  const needs = part
    ? (part.needs ?? [])
    : (stepsOf(planningOf(at.events).plans).get(of)?.needs ?? []);
  if (!needs.some((need) => need.on === on))
    throw new Error("This need is no longer there. Reload the page.");
  const changed = needs.map((need) => (need.on === on ? { on, of: kind } : need));
  const person = { kind: "call", by: "person" } as const;
  at.put(
    part
      ? { ...person, tool: "part-edit", part: of, needs: changed }
      : { ...person, tool: "step-edit", step: of, needs: changed },
  );
  return Promise.resolve({});
}
