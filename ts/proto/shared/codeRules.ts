// The rules for code a builder keeps to and a judge reads, as the server keeps them and the page
// shows them.

// architecture: how the code is divided; a planner gets these too. workflow: how a builder works.
// code: how code is written.
export type CodeRuleKind = "architecture" | "workflow" | "code";
export const CODE_RULE_KINDS: readonly CodeRuleKind[] = ["architecture", "workflow", "code"];

export interface CodeRule {
  readonly id: string;
  readonly text: string;
  readonly why: string;
  readonly kind: CodeRuleKind;
  // The checkpoint at which a judge reads it.
  readonly when: "thing" | "step";
  // The project whose own rule it is, or null for a rule of all projects.
  readonly project: string | null;
}
// A rule as one place sees it: whether it holds there, and whether that was switched there or
// comes from all projects.
export interface RuleInForce extends CodeRule {
  readonly on: boolean;
  readonly switchedHere: boolean;
}
