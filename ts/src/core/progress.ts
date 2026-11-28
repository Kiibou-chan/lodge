import { gateOf, stepMismatch, type TaskFacts } from "./progress-gate.ts";
import {
  type Basis,
  type ClaimCheck,
  END_STEP,
  type ReviewVersion,
  type Severity,
  type Step,
  type StepMove,
  type StepPosition,
  type Workflow,
  type WorkflowProblem,
} from "./workflow.ts";

/** @public */
export type Settled =
  | { readonly kind: "stay"; readonly why: readonly string[] }
  | {
      readonly kind: "move";
      readonly to: string;
      readonly basis: Basis;
      readonly skipped: readonly string[];
      readonly rests: readonly number[];
      readonly claims: readonly number[];
    };
// Weakest first.
const BASES: readonly Basis[] = ["reported", "checked", "go"];
const ABOVE: Readonly<Record<"important" | "minor" | "none", ReadonlySet<Severity>>> = {
  important: new Set(["blocking"]),
  minor: new Set(["blocking", "important"]),
  none: new Set(["blocking", "important", "minor"]),
};

function stepNamed(workflow: Workflow, name: string): Step | undefined {
  return workflow.steps.find((s) => s.name === name);
}
function stay(...why: string[]): Settled {
  return { kind: "stay", why };
}
function moveTo(
  to: string,
  basis: Basis,
  rests: readonly number[] = [],
  claims: readonly number[] = [],
): Settled {
  return { kind: "move", to, basis, skipped: [], rests, claims };
}
/** @public */
export function successor(workflow: Workflow, step: string): string {
  if (step === END_STEP) return END_STEP;
  const found = stepNamed(workflow, step);
  if (found === undefined) throw new RangeError(`the workflow has no step named ${step}`);
  return found.onPass;
}
// A run's or a person's identity; versions from one uploader are one review.
function uploaderKey(review: ReviewVersion): string {
  const { uploader } = review;
  if (uploader === null) return "none";
  return "person" in uploader ? `person:${uploader.person}` : `run:${uploader.run}`;
}
// A person's review, or one a step run started for this step and entry uploaded with its own token.
function qualifies(review: ReviewVersion, position: StepPosition, step: Step): boolean {
  if (review.findings === null) return false;
  if (review.step !== position.step || review.entry !== position.entry) return false;
  const { uploader } = review;
  if (uploader === null) return false;
  if ("person" in uploader) return true;
  if (
    uploader.role === null ||
    uploader.step !== position.step ||
    uploader.entry !== position.entry
  )
    return false;
  return step.acts.kind !== "agent" || uploader.role === step.acts.role;
}
function settleOnFindings(facts: TaskFacts, above: "important" | "minor" | "none"): Settled {
  const { position, step } = facts;
  const counted = facts.reviews.filter((r) => qualifies(r, position, step));
  const failing = counted.filter((r) => r.findings?.some((f) => ABOVE[above].has(f.severity)));
  if (failing.length > 0) {
    if (step.onFail === null)
      return stay(
        `review ${failing[0]?.version} has findings above ${above}, and ${step.name} names no on_fail`,
      );
    return moveTo(step.onFail, "reported");
  }
  const reviewers = new Set(counted.map(uploaderKey)).size;
  if (reviewers < step.reviews)
    return stay(
      `${step.name} has qualifying reviews from ${reviewers} of ${step.reviews} reviewers at this entry`,
    );
  const gate = gateOf(facts);
  const problems = [...gate.missing, ...gate.unchecked];
  if (problems.length > 0) return stay(...problems);
  return step.requires === "checked"
    ? moveTo(step.onPass, "checked", [], gate.claims)
    : moveTo(step.onPass, "reported");
}
function weakest(bases: readonly Basis[]): Basis {
  return BASES.find((b) => bases.includes(b)) ?? "reported";
}
function settleOnChildren(facts: TaskFacts): Settled {
  const { children, step } = facts;
  if (children.length === 0) return stay(`${facts.position.task} has no child task yet`);
  const open = children.filter((c) => c.position.step !== END_STEP);
  if (open.length > 0) return stay(childrenOpen(open.map((c) => c.position.task)));
  const gate = gateOf(facts);
  const problems = [...gate.missing, ...gate.unchecked];
  if (problems.length > 0) return stay(...problems);
  const bases = children.map((c) => c.lastBasis ?? "reported");
  const basis = weakest(step.requires === "checked" ? [...bases, "checked"] : bases);
  const rests = children.flatMap((c) => (c.lastMove === null ? [] : [c.lastMove]));
  return moveTo(step.onPass, basis, rests, gate.claims);
}
function childrenOpen(tasks: readonly string[]): string {
  return `child tasks still open: ${tasks.join(", ")}`;
}
/** @public */
// Lodge's own move of a task: on its reviews' findings, or on its children all reaching done.
export function settle(workflow: Workflow, facts: TaskFacts): Settled {
  const { position, step } = facts;
  if (position.step === END_STEP) return stay(`${position.task} is done`);
  const mismatch = stepMismatch(workflow, facts);
  if (mismatch !== null) return stay(mismatch);
  const { movesOn } = step;
  if (movesOn.kind === "findings") return settleOnFindings(facts, movesOn.above);
  if (movesOn.kind === "children-done") return settleOnChildren(facts);
  if (movesOn.kind === "go") return stay(`${step.name} moves on by a go`);
  return stay(`${step.name} moves on when a run for ${step.onPass} starts`);
}
/** @public */
// A go passes a findings threshold and a `next` step, never an open child or a missing output.
// An unconfirmed checked item holds every go but the task's owner's own, which `from: "owner"`
// marks (a person acting herself, not relayed); that move rests on her go and lists no claims.
export function goMove(
  workflow: Workflow,
  facts: TaskFacts,
  from: "owner" | "agent" | "relayed",
): Settled {
  const { position, step } = facts;
  if (position.step === END_STEP) return stay(`${position.task} is done`);
  const mismatch = stepMismatch(workflow, facts);
  if (mismatch !== null) return stay(mismatch);
  if (step.movesOn.kind === "children-done") {
    const open = facts.children.filter((c) => c.position.step !== END_STEP);
    if (open.length > 0) return stay(childrenOpen(open.map((c) => c.position.task)));
  }
  const gate = gateOf(facts);
  if (gate.missing.length > 0) return stay(...gate.missing, ...gate.unchecked);
  if (from === "owner") return moveTo(step.onPass, "go");
  if (gate.unchecked.length > 0) return stay(...gate.unchecked);
  return moveTo(step.onPass, "go", [], gate.claims);
}
/** @public */
// The step a send-back reaches: `on_fail` when no target is named, else any step at or before
// the current one; from done, any step named.
export function sendBack(
  workflow: Workflow,
  from: string,
  target: string | null,
): string | WorkflowProblem {
  const problem = (message: string): WorkflowProblem => ({ step: from, message });
  const fromIndex =
    from === END_STEP ? workflow.steps.length : workflow.steps.findIndex((s) => s.name === from);
  if (fromIndex < 0) return problem(`the workflow has no step named ${from}`);
  if (target === null) {
    const onFail = workflow.steps[fromIndex]?.onFail ?? null;
    return onFail ?? problem(`${from} names no on_fail; name the step to send it back to`);
  }
  const targetIndex = workflow.steps.findIndex((s) => s.name === target);
  if (targetIndex < 0) return problem(`the workflow has no step named ${target}`);
  if (targetIndex > fromIndex)
    return problem(`${target} comes after ${from}; send back to it or an earlier step`);
  return target;
}
/** @public */
// A relayed move counts as reported until the person confirms the act that made it, and a move
// counts as reported once any claim check it rests on is withdrawn or cannot be found in `checks`.
export function effectiveBasis(
  move: StepMove,
  relayedState: "open" | "flagged" | "approved" | "declined" | "reversed" | null,
  checks: readonly ClaimCheck[],
): Basis {
  if (move.relayed !== null && relayedState !== "approved") return "reported";
  const standing = move.claims.every((seq) => checks.some((c) => c.seq === seq && !c.withdrawn));
  return standing ? move.basis : "reported";
}
