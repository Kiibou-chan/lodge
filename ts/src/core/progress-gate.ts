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
// What lodge knows of a task at its step: reviews and outputs at this entry, claim checks in the
// order they were run, and each child's position with its last move and that move's basis.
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

// The reasons a task may not move on from its current step: outputs missing at this entry, and,
// on a `requires: checked` step, items whose last check at this entry is not a standing confirmation.
export function moveOnProblems(facts: TaskFacts): readonly string[] {
  const { position, step } = facts;
  const missing = step.gives
    .filter((kind) => !facts.gives.has(kind))
    .map(
      (kind) => `${step.name} must leave a ${kind} at entry ${position.entry}; none was uploaded`,
    );
  if (step.requires !== "checked") return missing;
  const unchecked = step.checklist
    .filter((item) => item.check !== null)
    .filter((item) => {
      const last = facts.checks
        .filter(
          (c) =>
            c.task === position.task &&
            c.step === position.step &&
            c.entry === position.entry &&
            c.item === item.item &&
            c.kind === item.check,
        )
        .at(-1);
      return last === undefined || last.outcome !== "confirmed" || last.withdrawn;
    })
    .map((item) => `${step.name} requires "${item.item}" checked by lodge; it is not confirmed`);
  return [...missing, ...unchecked];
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
  if (step === position.step) return [];
  const current = facts.step;
  if (step !== current.then)
    return [
      `${position.task} is at ${position.step}; a run may start only for it or for ${current.then}`,
    ];
  if (current.movesOn.kind !== "next")
    return [
      `${current.name} moves on by ${moveName(current.movesOn.kind)}, not by the start of ${step}`,
    ];
  return moveOnProblems(facts);
}
function moveName(kind: "go" | "findings" | "children-done"): string {
  if (kind === "go") return "a go";
  if (kind === "findings") return "its reviews' findings";
  return "its children reaching done";
}
