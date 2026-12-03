import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { Contract, Step } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { taskPath } from "../../parts/taskPaths.ts";
import { ContractLines } from "../run/ContractLines.tsx";
import { STEP_WORDS } from "./words.ts";

interface Props {
  readonly project: string;
  readonly step: Step;
  readonly number: number;
  readonly contract: Contract | undefined;
  // The names of the project's parts, for what another part covers.
  readonly parts: ReadonlyMap<string, string>;
  // Whether the list says how its rows stand already, as a proposal does.
  readonly plain?: boolean;
  // The rows of the subpart's own plan, once it has some.
  readonly children?: ComponentChildren;
}
// One subpart of a plan: what it can do when it is built, its contract, and once it is planned
// the rows of its own plan.
export function SubRow({ project, step, number, contract, parts, plain, children }: Props) {
  const words = STEP_WORDS[step.state];
  return (
    <li class="step subpart" data-state={step.state}>
      <Memory at={`step/${step.id}`}>
        <Fold name={`sub/${step.state}`} open>
          <summary class="step-head">
            <span class="part-number">{number}</span>
            {step.task ? (
              <Link class="step-name" href={taskPath(project, step.task)}>
                {step.name}
              </Link>
            ) : (
              <span class="step-name">{step.name}</span>
            )}
            <span class="tag">Subpart</span>
            {!plain && (
              <span
                class="step-chip"
                data-tone={words.tone}
                data-done={words.done ? "" : undefined}
              >
                {step.state === "building" ? "Being built" : words.text}
              </span>
            )}
          </summary>
          <div class="step-body">
            <p>{step.text}</p>
            {contract && contract.lines.length > 0 && (
              <Fold name="contract" class="contract-fold">
                <summary>Contract, {count(contract.lines.length, "line")}</summary>
                <ContractLines contract={contract} parts={parts} />
              </Fold>
            )}
            {step.state === "draft" && (
              <p class="meta">Gets its own plan. You accept its contract when you plan it.</p>
            )}
            <PartNotes notes={step.notes} />
            {children}
          </div>
        </Fold>
      </Memory>
    </li>
  );
}
