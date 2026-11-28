import { type TaskKind, TaskState } from "./tasks.ts";
import type { TokenCounts } from "./usage.ts";

export const END_STEP = TaskState.DONE;
/** @public */
export type PersonRole = "owner" | "member";
/** @public */
export type Acts =
  | { readonly kind: "person-role"; readonly role: PersonRole }
  | { readonly kind: "person"; readonly name: string }
  | { readonly kind: "lodge" }
  | { readonly kind: "agent"; readonly role: string };
/** @public */
export type Severity = "blocking" | "important" | "minor";
/** @public */
export type MovesOn =
  | { readonly kind: "go" }
  | { readonly kind: "next" }
  | { readonly kind: "findings"; readonly above: "important" | "minor" | "none" }
  | { readonly kind: "children-done" };
/** @public */
export type ClaimKind = "commit" | "pushed" | "merged" | "gate";
/** @public */
export interface ChecklistItem {
  readonly item: string;
  readonly check: ClaimKind | null;
}
/** @public */
export interface Step {
  readonly name: string;
  readonly acts: Acts;
  readonly movesOn: MovesOn;
  readonly reviews: number;
  readonly starts: "lodge" | "suggest" | "hand";
  readonly runsOn: string;
  readonly takes: readonly string[];
  readonly gives: readonly string[];
  readonly onFail: string | null;
  readonly then: string;
  readonly checklist: readonly ChecklistItem[];
  readonly requires: "reported" | "checked";
}
/** @public */
// Who may start which step role, narrowing step 4's fixed limits.
export interface StartRules {
  readonly mayStartRoles: Readonly<Record<string, readonly string[]>>;
  readonly maxDepth: number;
  readonly maxLive: number;
}
export interface Workflow {
  readonly kind: TaskKind;
  readonly steps: readonly Step[];
  readonly start: StartRules;
}
export interface StoredWorkflow {
  readonly project: string;
  readonly version: number;
  readonly text: string;
  readonly workflow: Workflow;
  readonly by: string;
  readonly at: string;
}
/** @public */
export interface WorkflowProblem {
  readonly step: string | null;
  readonly message: string;
}
/** @public */
export type Basis = "go" | "reported" | "checked";
// A task's place in its workflow: the step, the entry number there, and entries into every step.
export interface StepPosition {
  readonly task: string;
  readonly kind: TaskKind;
  readonly step: string;
  readonly entry: number;
  readonly entries: Readonly<Record<string, number>>;
  readonly since: string;
}
// rests: the child moves a children_done move rested on; reverses: the move a reversal undoes.
export interface StepMove {
  readonly task: string;
  readonly from: string | null;
  readonly to: string;
  readonly entry: number;
  readonly basis: Basis;
  readonly by: string;
  readonly reason: string | null;
  readonly skipped: readonly string[];
  readonly relayed: number | null;
  readonly claims: readonly number[];
  readonly rests: readonly number[];
  readonly reverses: number | null;
  readonly at: string;
}
export type Outcome = "confirmed" | "unknown";
// `seq` is the check's place in the project's record; a later check of the same item wins.
export interface ClaimCheck {
  readonly seq: number;
  readonly task: string;
  readonly step: string;
  readonly entry: number;
  readonly item: string;
  readonly kind: ClaimKind;
  readonly outcome: Outcome;
  readonly reason: string;
  readonly settings: number;
  readonly withdrawn: boolean;
  readonly at: string;
}
/** @public */
export interface Finding {
  readonly severity: Severity;
  readonly text: string;
}
/** @public */
// uploader is null for a review neither a person nor a step run uploaded.
export interface ReviewVersion {
  readonly version: number;
  readonly step: string | null;
  readonly entry: number | null;
  readonly uploader:
    | { readonly person: string }
    | {
        readonly run: string;
        readonly role: string | null;
        readonly step: string | null;
        readonly entry: number | null;
      }
    | null;
  readonly findings: readonly Finding[] | null;
}
export const ActKind = {
  WORKFLOW: "workflow-change",
  START_RULES: "start-rules-change",
  RULES: "rules-change",
  GO: "go",
  SEND_BACK: "send-back",
  REOPEN: "reopen",
  REPOSITORY: "repository-change",
  SETTINGS: "settings-change",
  MESSAGE: "message",
} as const;
export type ActKind = (typeof ActKind)[keyof typeof ActKind];
export type ActRule = "hold" | "at-once";
// The kinds that widen an agent's own rights: always held, whatever is stored.
export const FIXED_HOLD: ReadonlySet<ActKind> = new Set([
  ActKind.WORKFLOW,
  ActKind.START_RULES,
  ActKind.RULES,
]);
export interface ProcessSettings {
  readonly repository: string | null;
  readonly remote: string;
  readonly base: string;
  readonly silentAfter: number;
}
export type ActRules = Readonly<Record<ActKind, ActRule>>;
export type StoredActRules = Partial<ActRules>;
export const DEFAULT_ACT_RULES: ActRules = Object.fromEntries(
  Object.values(ActKind).map((kind) => [kind, FIXED_HOLD.has(kind) ? "hold" : "at-once"]),
) as ActRules;
export function ruleFor(rules: StoredActRules, kind: ActKind): ActRule {
  if (FIXED_HOLD.has(kind)) return "hold";
  return rules[kind] ?? DEFAULT_ACT_RULES[kind];
}
/** @public */
export interface UsageDelta {
  readonly run: string;
  readonly claudeSession: string;
  readonly seq: number;
  readonly step: string | null;
  readonly entry: number | null;
  readonly total: TokenCounts | null;
}
/** @public */
export interface UsageTotal {
  readonly step: string;
  readonly entry: number;
  readonly counts: TokenCounts;
  readonly unknownReports: number;
  readonly unstamped: number;
}
/** @public */
export type Flag =
  | { readonly kind: "silent"; readonly run: string; readonly since: string }
  | { readonly kind: "fix-round"; readonly step: string; readonly round: number };
