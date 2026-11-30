// The writing rules and the checks of agent text, which the server does not have yet. Rules live in
// memory, and the checks are the seeded sample runs.
import { STARTING_RULES } from "./rules.ts";
import type { Check, Rule, Run } from "./types.ts";

// How often an agent may redraft a text before it is published with its findings.
const REDRAFT_LIMIT = 2;

export function writingDesk(runs: ReadonlyMap<string, Run>, checked: ReadonlySet<string>) {
  let rules: readonly Rule[] = STARTING_RULES;
  let minted = 0;
  const revisions = new Map<string, string>();
  const check = (project: string, target: string): Check | null => {
    const run = runs.get(target);
    if (run) {
      const state = run.left.length > 0 ? "left" : "redrafted";
      const revision = revisions.get(target) ?? null;
      return { state, rules: rules.length, limit: REDRAFT_LIMIT, revision, ...run };
    }
    return checked.has(project) ? { state: "clean", rules: rules.length } : null;
  };
  return {
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Record<string, unknown>): unknown {
      if (operation === "writing-rules") return { rules };
      if (operation === "writing-check")
        return { check: check(body["project"] as string, body["target"] as string) };
      if (operation === "writing-revise") {
        revisions.set(body["target"] as string, body["text"] as string);
        return {};
      }
      if (operation === "writing-rule-remove") {
        rules = rules.filter((each) => each.id !== body["id"]);
        return {};
      }
      if (operation !== "writing-rule-set") return undefined;
      const sent = body["rule"] as Rule;
      if (sent.id === "") {
        minted += 1;
        rules = [...rules, { ...sent, id: `own-${minted}` }];
      } else rules = rules.map((each) => (each.id === sent.id ? sent : each));
      return {};
    },
  };
}
