import {
  type Basis,
  type ClaimCheck,
  END_STEP,
  type ReviewVersion,
  type Step,
  type StepPosition,
  type Workflow,
} from "./workflow.ts";

/** @public */
// What lodge knows of a task at its step: reviews and outputs at this entry, claim checks in any
// order (the gate sorts them by `seq`), and each child's position with its last move and that move's basis.
export interface TaskFacts {
  readonly position: StepPosition;
  readonly step: Step;
  readonly reviews: readonly ReviewVersion[];
  readonly gives: ReadonlySet<string>;
  readonly checks: readonly ClaimCheck[];
  readonly children: readonly {
    readonly position: StepPosition;
    readonly lastMove: number | null;
    readonly lastBasis: Basis | null;
  }[];
}

// What holds a task at its step: outputs missing at this entry, and, on a `requires: checked`
// step, items whose last check (highest `seq`) at this entry is not a standing confirmation; with
// the `seq`s of the confirmations the move rests on.
interface Gate {
  readonly missing: readonly string[];
  readonly unchecked: readonly string[];
  readonly claims: readonly number[];
}
export function gateOf(facts: TaskFacts): Gate {
  const { position, step } = facts;
  const missing = step.gives
    .filter((kind) => !facts.gives.has(kind))
    .map(
      (kind) => `${step.name} must leave a ${kind} at entry ${position.entry}; none was uploaded`,
    );
  if (step.requires !== "checked") return { missing, unchecked: [], claims: [] };
  const bySeq = [...facts.checks].sort((a, b) => a.seq - b.seq);
  const unchecked: string[] = [];
  const claims: number[] = [];
  for (const item of step.checklist) {
    if (item.check === null) continue;
    const last = bySeq
      .filter(
        (c) =>
          c.task === position.task &&
          c.step === position.step &&
          c.entry === position.entry &&
          c.item === item.item &&
          c.kind === item.check,
      )
      .at(-1);
    if (last === undefined || last.outcome !== "confirmed" || last.withdrawn)
      unchecked.push(
        `${step.name} requires "${item.item}" checked by lodge, and it is not confirmed; until it is, only the task's owner, with her own go, moves the task on`,
      );
    else claims.push(last.seq);
  }
  return { missing, unchecked, claims };
}
// A reason when the facts carry a step other than the one the workflow names at the task's position.
export function stepMismatch(workflow: Workflow, facts: TaskFacts): string | null {
  const { position } = facts;
  const named = workflow.steps.find((s) => s.name === position.step);
  if (named === undefined) return `the workflow has no step named ${position.step}`;
  if (named.name !== facts.step.name)
    return `${position.task} is at ${position.step}, not at ${facts.step.name}`;
  return null;
}
/** @public */
// The reasons a step run for `step` may not start: only the current step, or the step `then`
// names on a step that moves on at the next step's start once its own gate holds.
export function nextStartProblems(
  workflow: Workflow,
  facts: TaskFacts,
  step: string,
): readonly string[] {
  const { position } = facts;
  if (position.step === END_STEP) return [`${position.task} is done; send it back first`];
  if (!workflow.steps.some((s) => s.name === step))
    return [`the workflow has no step named ${step}`];
  const mismatch = stepMismatch(workflow, facts);
  if (mismatch !== null) return [mismatch];
  if (step === position.step) return [];
  const current = facts.step;
  if (step !== current.onPass) {
    const also = current.onPass === END_STEP ? "" : ` or for ${current.onPass}`;
    return [`${position.task} is at ${position.step}; a run may start only for it${also}`];
  }
  if (current.movesOn.kind !== "next")
    return [
      `${current.name} moves on by ${moveName(current.movesOn.kind)}, not by the start of ${step}`,
    ];
  const { missing, unchecked } = gateOf(facts);
  return [...missing, ...unchecked];
}
function moveName(kind: "go" | "findings" | "children-done"): string {
  if (kind === "go") return "a go";
  if (kind === "findings") return "its reviews' findings";
  return "its children reaching done";
}
