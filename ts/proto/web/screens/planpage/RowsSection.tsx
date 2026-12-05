import { Link } from "wouter-preact";
import { lineMark } from "../../../shared/lines.ts";
import { type Plan, type Planning, planOn, type Step } from "../../../shared/plans.ts";
import { standsInFor } from "../../../shared/standIn.ts";
import type { Building } from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { SayAbout } from "../../parts/chat/chatRefs.tsx";
import { count, listed } from "../../parts/count.ts";
import { planPagePath, taskPath } from "../../parts/taskPaths.ts";
import { usePassed } from "../plan/passedHere.ts";
import { planStepChip } from "../plan/stepWaits.ts";
import { namedIn } from "../plan/words.ts";
import { needWords } from "../run/words.ts";
import { CheckMark } from "../shape/CheckMark.tsx";
import type { Trail } from "./lineTrail.ts";
import { NeedKind } from "./NeedKind.tsx";
import { PlanSection } from "./PlanSection.tsx";
import { StepLanes } from "./StepLanes.tsx";
import { lineHref } from "./stageLinks.ts";
import { rowsWords } from "./words.ts";

interface Props {
  readonly project: string;
  readonly planning: Planning;
  readonly plan: Plan;
  readonly building: Building | null;
  readonly trail: Trail | null;
  readonly onPick: (line: number | null) => void;
  readonly onChanged: () => void;
}

// What a row needs, each by its number in this plan or by its name and plan elsewhere.
const needsOf = (planning: Planning, step: Step) =>
  step.needs.map((need) => {
    const name =
      namedIn(planning.plans, step.under, need.on)?.text ?? planning.names.get(need.on) ?? need.on;
    return need.of === "built" ? `${name} built` : needWords(name, need.of);
  });

interface RowProps extends Omit<Props, "plan" | "onPick"> {
  readonly plan: Plan;
  readonly step: Step;
  readonly number: number;
}
function Row({ project, planning, plan, building, step, number, trail, onChanged }: RowProps) {
  const own = new Set(plan.steps.map((each) => each.id));
  const standIn = standsInFor(planning, step);
  const sub = step.sub ? planOn(planning.plans, step.id) : undefined;
  const words = planStepChip(planning.plans, step, usePassed());
  const running = building?.running?.step === step.id ? building.running : null;
  const needs = needsOf(planning, step);
  return (
    <li
      class="plan-row"
      id={`row-${step.id}`}
      data-state={step.state}
      data-lit={trail?.rows.has(step.id) ? "" : undefined}
      data-dim={trail && !trail.rows.has(step.id) ? "" : undefined}
    >
      <p class="plan-row-head">
        <span class="part-number">{number}</span>
        {sub ? (
          <Link class="step-name" href={planPagePath(project, step.id)}>
            {step.name}
          </Link>
        ) : (
          <span class="step-name">{step.name}</span>
        )}
        <span class="tag">{step.sub ? "Subpart" : "Step"}</span>
        <span class="step-chip" data-tone={words.tone} data-done={words.done ? "" : undefined}>
          {step.sub && step.state === "building" ? "Being built" : words.text}
        </span>
        <CheckMark texts={step.notes} />
        {standIn.length > 0 && (
          <span class="step-chip" data-tone="held" title={`Stands in for ${listed(standIn)}`}>
            Built against a stand-in
          </span>
        )}
      </p>
      {step.lines.length > 0 && (
        <p class="plan-row-lines">
          {step.lines.map(({ line, part }) => (
            <Link key={line} class="plan-mark" href={lineHref(project, plan.of, line)}>
              {lineMark(line)}
              {part !== undefined && <span class="meta"> only: {part}</span>}
            </Link>
          ))}
        </p>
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
      {step.needs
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
      {running && (
        <p class="step-running" data-tone="go">
          {running.status}
        </p>
      )}
      {/* The build of a step is shown on its task's page. */}
      {!step.sub && step.task !== null && step.runs.length > 0 && (
        <p class="meta">
          <Link href={taskPath(project, step.task)}>Open the build</Link>
        </p>
      )}
      {step.sub && !sub && step.state === "draft" && (
        <p class="meta">Gets a plan of its own once this plan is accepted.</p>
      )}
      <SayAbout
        about={{ key: `row-${step.id}`, label: `Step ${number}`, text: step.name, id: step.id }}
      />
    </li>
  );
}

// The plan's rows in order: each step and subpart with the contract lines it works on, what it
// builds, how one sees that it is built, what it needs, and how it stands.
export function RowsSection(props: Props) {
  const { plan } = props;
  return (
    <PlanSection
      id="plan-rows"
      stands={rowsWords(plan)}
      empty={plan.steps.length === 0 && plan.leaves.length === 0}
    >
      {plan.steps.length === 0 ? (
        <p class="meta">The session names the steps once the contract is accepted.</p>
      ) : (
        <>
          {props.trail && (
            <p class="line-picked">
              <span>
                Following contract line {lineMark(props.trail.line)}: the steps that work on it
                stand out.
              </span>
              <Button variant="quiet" onClick={() => props.onPick(null)}>
                Show every step alike
              </Button>
            </p>
          )}
          <StepLanes planning={props.planning} plan={plan} lit={props.trail?.rows ?? null} />
          <ol class="plan-rows">
            {plan.steps.map((step, at) => (
              <Row key={step.id} {...props} step={step} number={at + 1} />
            ))}
          </ol>
        </>
      )}
      {plan.leaves.length > 0 && (
        <p class="meta">
          This plan builds nothing of {count(plan.leaves.length, "entry", "entries")} of its part.
        </p>
      )}
    </PlanSection>
  );
}
