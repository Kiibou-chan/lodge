import { MAX_DEPTH, MAX_LIVE_PER_ROOT } from "./runner-modes.ts";
import type { StartRules } from "./workflow.ts";

function whole(n: number, least: number): boolean {
  return Number.isInteger(n) && n >= least;
}
/** @public */
// The reasons the start rules refuse a step run of `role`; they only narrow step 4's fixed rule,
// which bounds every launch before them. `newDepth` is the new run's depth, `live` the chain's runs
// not ended; a bound or count that is not a whole number refuses the start.
export function startRuleProblems(
  rules: StartRules,
  starter: { readonly person: boolean; readonly role: string | null },
  role: string,
  newDepth: number,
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
  if (!whole(rules.maxDepth, 0) || !whole(newDepth, 0))
    problems.push(
      `the new run's depth (${newDepth}) or the start rules' depth bound (${rules.maxDepth}) is not a whole number`,
    );
  else {
    const maxDepth = Math.min(rules.maxDepth, MAX_DEPTH);
    if (newDepth > maxDepth)
      problems.push(
        `a run at depth ${newDepth} is deeper than the start rules allow (${maxDepth})`,
      );
  }
  if (!whole(rules.maxLive, 1) || !whole(live, 0))
    problems.push(
      `the chain's live runs (${live}) or the start rules' live bound (${rules.maxLive}) is not a whole number`,
    );
  else {
    const maxLive = Math.min(rules.maxLive, MAX_LIVE_PER_ROOT);
    if (live >= maxLive)
      problems.push(
        `the chain already has ${live} live runs, and the start rules allow ${maxLive}`,
      );
  }
  return problems;
}
