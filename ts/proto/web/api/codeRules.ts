import type { CodeRuleKind, RuleInForce } from "../../shared/codeRules.ts";
import { call } from "./client.ts";

// The rules for code as one project, or all projects where `project` is null, sees them.
export const listCodeRules = (project: string | null) =>
  call<{ rules: readonly RuleInForce[] }>("code-rules", { project }).then((answer) => answer.rules);
// Switches a rule on or off for one project, or for all projects.
export const switchCodeRule = (project: string | null, id: string, on: boolean) =>
  call("code-rule-switch", { project, id, on });
// A rule of one project's own, or of all projects.
export const addCodeRule = (
  project: string | null,
  rule: { readonly text: string; readonly why: string; readonly kind: CodeRuleKind },
) => call("code-rule-add", { project, ...rule });
