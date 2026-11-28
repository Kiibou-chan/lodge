import { MAX_DEPTH } from "./runner-modes.ts";
import type { StartRules } from "./workflow.ts";

/** @public */
// The reasons the start rules refuse a step run of `role`; they only narrow step 4's fixed rule,
// which bounds every launch before them. `depth` is the new run's, `live` the chain's runs not ended.
export function startRuleProblems(
  rules: StartRules,
  starter: { readonly person: boolean; readonly role: string | null; readonly depth: number },
  role: string,
  live: number,
): readonly string[] {
  const problems: string[] = [];
  if (!starter.person) {
    if (starter.role === null)
      problems.push("a plain session holds no role and starts no step run");
    else if (!Object.hasOwn(rules.mayStartRoles, starter.role))
      problems.push(`the start rules let a ${starter.role} start no step run`);
    else if (!rules.mayStartRoles[starter.role]?.includes(role))
      problems.push(`the start rules do not let a ${starter.role} start a ${role}`);
  }
  const maxDepth = Math.min(rules.maxDepth, MAX_DEPTH);
  if (starter.depth > maxDepth)
    problems.push(
      `a run at depth ${starter.depth} is deeper than the start rules allow (${maxDepth})`,
    );
  if (live >= rules.maxLive)
    problems.push(
      `the chain already has ${live} live runs, and the start rules allow ${rules.maxLive}`,
    );
  return problems;
}
