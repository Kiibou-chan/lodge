// What a part or a step needs of others, as a session's call names it.
import { NEEDS_OF, type Need, type NeedOf } from "../../shared/planCalls.ts";
import { planningOf, ringWith } from "../../shared/plans.ts";
import type { ChatLog } from "./log.ts";
import { standing } from "./standing.ts";

const HOW =
  '"needs" is a list. Each entry has "on", the ID of what is needed, and "of", one of four. "contract" is where only what the other promises is needed. "shape" is where its shape of the code is needed to work out this one\'s. "built" is where it has to be built before this one is built. "built-first" is where this one can only be planned once the other is built';

// The needs a call gives to `of`, checked, or a refusal: each names a part, or for a row a part or
// a row, and nothing ends up needing itself. `of` is null for something the call only now names.
export function needsIn(
  log: ChatLog,
  value: unknown,
  of: string | null,
  kind: "part" | "row",
  under?: string,
): readonly Need[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "object" || each === null))
    throw new Error(HOW);
  const planning = planningOf(log.events);
  const parts = new Set(standing(log).parts.map((part) => part.id));
  const known = (id: string) => parts.has(id) || (kind === "row" && planning.names.has(id));
  const needs = (value as Record<string, unknown>[]).map((each): Need => {
    const on = String(each["on"]);
    if (!known(on) || on === of)
      throw new Error(
        kind === "part"
          ? `${on} is no other part: a part needs something of parts, which are ${[...parts].filter((id) => id !== of).join(", ") || "none"}. ${HOW}`
          : `${on} is no part and no step of this chat. ${HOW}`,
      );
    if (!NEEDS_OF.includes(each["of"] as NeedOf)) throw new Error(HOW);
    return { on, of: each["of"] as NeedOf };
  });
  if (of !== null && ringWith(planning, of, needs, under))
    throw new Error("these would need each other in a ring: leave one of the needs out");
  return needs;
}
