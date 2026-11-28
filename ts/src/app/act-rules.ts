import { ActKind, type ActRule, FIXED_HOLD, type StoredActRules } from "#core";
import type { ActEffect, ActStamp } from "./act-model.ts";
import { LodgeError } from "./errors.ts";
import type { Actor } from "./ports.ts";
import type { ActHandler, Settings } from "./workflow-ports.ts";

const KINDS: ReadonlySet<string> = new Set(Object.values(ActKind));
const RULES: ReadonlySet<string> = new Set<ActRule>(["hold", "at-once"]);
// The act rules rules sets, or why it cannot: a known kind each, hold or at-once, and never
// at-once for a kind that is always held.
function actRules(rules: unknown): StoredActRules | readonly string[] {
  if (rules === null || typeof rules !== "object" || Array.isArray(rules))
    return ["rules: an object from act kind to hold or at-once"];
  const problems: string[] = [];
  for (const [kind, rule] of Object.entries(rules)) {
    if (!KINDS.has(kind)) problems.push(`${kind} is not a kind of act`);
    else if (typeof rule !== "string" || !RULES.has(rule))
      problems.push(`${kind}: the rule is hold or at-once`);
    else if (rule === "at-once" && FIXED_HOLD.has(kind as ActKind))
      problems.push(`${kind} is always held; it cannot be set at-once`);
  }
  if (!problems.length && !Object.keys(rules).length) problems.push("rules: name a kind of act");
  return problems.length ? problems : (rules as StoredActRules);
}
// Her own change of the act rules, kept for every kind it does not name.
export async function setRules(
  settings: Settings,
  project: string,
  actor: Actor,
  rules: unknown,
): Promise<StoredActRules> {
  if (actor.kind !== "person") throw new LodgeError("only a person sets the act rules directly");
  const checked = actRules(rules);
  if (Array.isArray(checked)) throw new LodgeError(`${checked.join("; ")}; nothing was written`);
  const read = await settings.acts(project);
  const written = await settings.setActs(
    project,
    actor,
    read,
    { ...read, ...(checked as StoredActRules) },
    null,
  );
  if (written === "already") throw new Error("a write with no stamp answered already");
  return written;
}
// The rules-change act: always held, so applied only as the person who approves it.
export function rulesChange(settings: Settings): ActHandler {
  const rulesOf = (payload: unknown) => {
    if (payload === null || typeof payload !== "object") return actRules(null);
    const other = Object.keys(payload).filter((key) => key !== "rules");
    if (other.length) return [`payload: only rules is read, not ${other.join(", ")}`];
    return actRules((payload as { rules?: unknown }).rules);
  };
  return {
    scope: "project",
    async check(_project, _actor, payload) {
      const checked = rulesOf(payload);
      return Array.isArray(checked) ? checked : [];
    },
    async apply(project, actor, payload, stamp: ActStamp) {
      const checked = rulesOf(payload);
      if (Array.isArray(checked)) throw new LodgeError(checked.join("; "));
      const before = await settings.acts(project);
      const effect: ActEffect = { before, after: { ...before, ...(checked as StoredActRules) } };
      const written = await settings.setActs(
        project,
        actor,
        before,
        effect.after as StoredActRules,
        {
          ...stamp,
          effect,
        },
      );
      return written === "already" ? "already" : effect;
    },
    async reversible() {
      return "a change to the act rules is never reversed; change them again";
    },
    async reverse() {
      throw new LodgeError("a change to the act rules is never reversed; change them again");
    },
  };
}
