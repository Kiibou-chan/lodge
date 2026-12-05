import type { ComponentChild } from "preact";
import { Link } from "wouter-preact";
import { lineMark } from "../../../shared/lines.ts";
import { type Plan, type Planning, planOn, type Step } from "../../../shared/plans.ts";
import { standsInFor } from "../../../shared/standIn.ts";
import type { Building } from "../../api/builds.ts";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { listed } from "../../parts/count.ts";
import { planPagePath, taskPath } from "../../parts/taskPaths.ts";
import { usePassed } from "../plan/passedHere.ts";
import { planStepChip } from "../plan/stepWaits.ts";
import { namedIn } from "../plan/words.ts";
import { needWords } from "../run/words.ts";
import { CheckMark } from "../shape/CheckMark.tsx";
import type { Trail } from "./lineTrail.ts";
import { NeedKind } from "./NeedKind.tsx";
import { lineHref } from "./stageLinks.ts";

// What a step needs, each by its name, in this plan or elsewhere.
export const needsOf = (planning: Planning, step: Step) =>
  step.needs.map((need) => {
    const name =
      namedIn(planning.plans, step.under, need.on)?.text ?? planning.names.get(need.on) ?? need.on;
    return need.of === "built" ? `${name} built` : needWords(name, need.of);
  });

type Chip = ReturnType<typeof planStepChip>;

export interface CardFacts {
  readonly project: string;
  // The plan the step is in.
  readonly of: string;
  readonly step: Step;
  readonly number: number;
  readonly chip: Chip;
  readonly needs: readonly string[];
  readonly standIn: readonly string[];
  // Whether the step is a subpart with a plan of its own.
  readonly subPlan: boolean;
  readonly running: string | null;
  // The line of the contract whose steps stand out, and picking one.
  readonly picked: number | null;
  readonly onPick: (line: number | null) => void;
  // Each need on something of another part, and the person's say about it.
  readonly outside: ComponentChild;
  readonly say: ComponentChild;
}

// One step in full: number and title, how it stands, the lines of the contract it works on, what
// it delivers, how one sees it is done, what it needs, and what can be said about it.
export function StepCardView({
  project,
  of,
  step,
  number,
  chip,
  needs,
  standIn,
  subPlan,
  running,
  picked,
  onPick,
  outside,
  say,
}: CardFacts) {
  return (
    <>
      <p class="plan-row-head">
        <span class="part-number">{number}</span>
        {subPlan ? (
          <Link class="step-name" href={planPagePath(project, step.id)}>
            {step.name}
          </Link>
        ) : (
          <span class="step-name">{step.name}</span>
        )}
        <span class="tag">{step.sub ? "Subpart" : "Step"}</span>
        <span class="step-chip" data-tone={chip.tone} data-done={chip.done ? "" : undefined}>
          {step.sub && step.state === "building" ? "Being built" : chip.text}
        </span>
        <CheckMark texts={step.notes} />
        {standIn.length > 0 && (
          <span class="step-chip" data-tone="held" title={`Stands in for ${listed(standIn)}`}>
            Built against a stand-in
          </span>
        )}
      </p>
      {step.lines.length > 0 && (
        <ul class="plan-row-lines">
          {step.lines.map(({ line, part }) => (
            <li key={line}>
              <Link class="plan-mark" href={lineHref(project, of, line)}>
                {lineMark(line)}
                {part !== undefined && <span class="meta"> only: {part}</span>}
              </Link>{" "}
              <button
                type="button"
                class="link plan-follow"
                aria-pressed={picked === line}
                onClick={() => onPick(picked === line ? null : line)}
              >
                {picked === line ? "Remove the marks" : "Mark what works on this line"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p>{step.text}</p>
      {!step.sub && <p class="meta">Done when: {step.shows}</p>}
      <p class="meta">Needs {needs.length === 0 ? "nothing" : listed(needs)}</p>
      {standIn.length > 0 && (
        <p class="meta">
          Built against what {listed(standIn.map((name) => `“${name}”`))} promises, which is not
          built yet.
        </p>
      )}
      {outside}
      {running !== null && (
        <p class="step-running" data-tone="go">
          {running}
        </p>
      )}
      {/* The build of a step is shown on its task's page. */}
      {!step.sub && step.task !== null && step.runs.length > 0 && (
        <p class="meta">
          <Link href={taskPath(project, step.task)}>Open the build</Link>
        </p>
      )}
      {step.sub && !subPlan && step.state === "draft" && (
        <p class="meta">Gets a plan of its own once this plan is accepted.</p>
      )}
      {say}
    </>
  );
}

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly trail: Trail | null;
  readonly onPick: (line: number | null) => void;
  readonly onChanged: () => void;
  readonly step: Step;
  readonly number: number;
}
export function StepCardBody({
  project,
  planning,
  plan,
  building,
  step,
  number,
  trail,
  onPick,
  onChanged,
}: Props) {
  const own = new Set(plan.steps.map((each) => each.id));
  const words = planStepChip(planning.plans, step, usePassed());
  const running = building?.running?.step === step.id ? building.running.status : null;
  return (
    <StepCardView
      project={project}
      of={plan.of}
      step={step}
      number={number}
      chip={words}
      needs={needsOf(planning, step)}
      standIn={standsInFor(planning, step)}
      subPlan={step.sub && planOn(planning.plans, step.id) !== undefined}
      running={running}
      picked={trail?.line ?? null}
      onPick={onPick}
      outside={step.needs
        .filter((need) => !own.has(need.on))
        .map((need) => (
          <p key={need.on} class="meta need-kind-line">
            Of “{planning.names.get(need.on) ?? need.on}” it needs{" "}
            <NeedKind
              project={project}
              thread={plan.of}
              of={step.id}
              on={need.on}
              kind={need.of}
              name={planning.names.get(need.on) ?? need.on}
              onChanged={onChanged}
            />
          </p>
        ))}
      say={
        <SayAbout
          about={{ key: `row-${step.id}`, label: `Step ${number}`, text: step.name, id: step.id }}
        />
      }
    />
  );
}
