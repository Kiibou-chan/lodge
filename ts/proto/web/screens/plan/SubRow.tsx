import type { ComponentChildren } from "preact";
import { Link } from "wouter-preact";
import type { Planning, Step } from "../../../shared/plans.ts";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { planningPath, planPagePath, taskPath } from "../../parts/taskPaths.ts";
import { ContractLines } from "../run/ContractLines.tsx";
import { HoldChips, NeedsLine } from "../run/Needs.tsx";
import { STEP_WORDS } from "./words.ts";

interface Props {
  readonly project: string;
  readonly step: Step;
  readonly number: number;
  readonly planning: Planning;
  // Whether the list says how its rows stand already, as a proposal does.
  readonly plain?: boolean;
  // The rows of the subpart's own plan, once it has some.
  readonly children?: ComponentChildren;
}
// One subpart of a plan: what it can do when it is built, its contract, and once it is planned
// the rows of its own plan.
export function SubRow({ project, step, number, planning, plain, children }: Props) {
  const words = STEP_WORDS[step.state];
  const contract = planning.contracts.get(step.id);
  const planned = step.state !== "draft";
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
            {!plain && step.state !== "built" && <HoldChips planning={planning} of={step.id} />}
          </summary>
          <div class="step-body">
            <p>{step.text}</p>
            <NeedsLine planning={planning} needs={step.needs} />
            {planned && (
              <p class="meta">
                <Link href={planPagePath(project, step.id)}>Open plan</Link> · Planned in its own
                chat. <Link href={planningPath(project, step.id)}>Open planning</Link>
              </p>
            )}
            {contract && contract.lines.length > 0 && (
              <Fold name="contract" class="contract-fold">
                <summary>Contract, {count(contract.lines.length, "line")}</summary>
                <ContractLines contract={contract} parts={planning.names} />
              </Fold>
            )}
            {step.state === "draft" && (
              <p class="meta">
                Gets its own plan in its own chat after this plan is accepted and its needs are met.
              </p>
            )}
            <PartNotes notes={step.notes} />
            {children}
          </div>
        </Fold>
      </Memory>
    </li>
  );
}
