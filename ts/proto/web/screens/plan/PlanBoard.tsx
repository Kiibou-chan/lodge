import { Link } from "wouter-preact";
import type { Plan } from "../../../shared/plans.ts";
import { acceptStep, sendBack, startBuilding, stopBuilding } from "../../api/builds.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { StepBar } from "../../parts/RunSteps.tsx";
import { chatPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import { type StepActs, StepRow } from "./StepRow.tsx";
import { useBuilding } from "./useBuilding.ts";
import { planWords } from "./words.ts";

interface Props {
  readonly project: string;
  // Every plan of the project, since a step may come after a step of another part's plan.
  readonly plans: readonly Plan[];
  readonly plan: Plan;
  readonly onChanged: () => void;
  // The one step to show, on that step's own page; without it every step.
  readonly only?: string;
  // Whether the place around the board says how far the plan is already.
  readonly bare?: boolean;
}
const BAR = { built: "done", building: "doing", look: "doing", asks: "doing" } as const;

// The steps of a plan in order, without anything to press: as a proposal shows them.
export function StepList({ project, plans, plan }: Omit<Props, "onChanged" | "only">) {
  return (
    <ol class="steps">
      {plan.steps.map((step, at) => (
        <StepRow
          key={step.id}
          project={project}
          plans={plans}
          step={step}
          number={at + 1}
          building={null}
          plain={plan.steps.every((each) => each.state === "draft")}
        />
      ))}
    </ol>
  );
}

// One part's plan: how far it is, what the person does next about it, and its steps in order,
// each with how its building stands. While a builder works the page follows it.
export function PlanBoard({ project, plans, plan, onChanged, only, bare }: Props) {
  const action = useAction("The builder was not started or stopped");
  const live = plan.state === "building";
  const { building, reload } = useBuilding(project, live, onChanged);
  const done = async (change: Promise<unknown>) => {
    await change;
    reload();
    onChanged();
  };
  const acts: StepActs = {
    action,
    build: (step) => done(startBuilding(project, step)),
    back: (step, text) => done(sendBack(project, step, text)),
    accept: (step) => done(acceptStep(project, step)),
  };
  const ready = plan.steps.filter((step) => step.state === "ready");
  const yours = plan.steps.filter((step) => step.state === "asks" || step.state === "look");
  const running = building?.running ?? null;
  const here = running && plan.steps.find((step) => step.id === running.step);
  return (
    <section class="plan-board" data-state={plan.state}>
      <p class="plan-stands">
        {!bare && <strong>{planWords(plan)}</strong>}
        {plan.state === "building" && (
          <StepBar
            steps={plan.steps.map((step) => ({
              text: step.id,
              state: BAR[step.state as keyof typeof BAR] ?? "todo",
            }))}
          />
        )}
        {plan.state === "planning" && (
          <span class="meta">
            The session works out this part's plan in the chat, and asks you its open points.{" "}
            <Link href={chatPath(project)}>Open the chat</Link>
          </span>
        )}
        {plan.state === "proposed" && (
          <span class="meta">
            {count(plan.steps.filter((step) => step.state === "draft").length, "step")} proposed.{" "}
            <Link href={chatPath(project)}>Answer in the chat</Link>
          </span>
        )}
        {yours.length > 0 && (
          <span class="meta" data-tone="question">
            {count(yours.length, "step")} {yours.length === 1 ? "waits" : "wait"} for you
          </span>
        )}
      </p>
      {plan.state === "building" && building && (
        <div class="plan-build">
          {here ? (
            <>
              <span data-tone="go">
                A builder is working on “{here.name}” · <Age at={running?.since ?? ""} />
              </span>
              <Button
                disabled={action.pending}
                onClick={() => void action.run(() => done(stopBuilding(project)))}
              >
                Stop the builder
              </Button>
            </>
          ) : running ? (
            <span class="meta">A builder is working on a step of another part.</span>
          ) : !building.live ? (
            <span class="meta">
              Builders do not run here: this prototype was started without a real session.
            </span>
          ) : building.folder === null ? (
            <span class="meta">
              This project has no folder to build in. Choose one in Settings, then start building.
            </span>
          ) : building.going && yours.length > 0 && ready.length === 0 ? (
            <span class="meta">The builder continues once you have answered.</span>
          ) : ready.length > 0 ? (
            <>
              <Button
                variant="primary"
                disabled={action.pending}
                onClick={() => void action.run(() => done(startBuilding(project, null)))}
              >
                Start building
              </Button>
              <span class="meta">
                Builds every step that is ready, one after another, in the project's folder.
              </span>
            </>
          ) : (
            yours.length === 0 && <span class="meta">No step is ready to build yet.</span>
          )}
          <Failure of={action} />
        </div>
      )}
      {plan.leaves.length > 0 && plan.state === "proposed" && (
        <p class="meta">
          This plan builds nothing of {count(plan.leaves.length, "entry", "entries")} of the part.
        </p>
      )}
      {plan.steps.length === 0 ? (
        plan.state !== "planning" && <p class="meta">This plan has no steps.</p>
      ) : (
        <ol class="steps">
          {plan.steps.map((step, at) =>
            only !== undefined && step.id !== only ? null : (
              <StepRow
                key={step.id}
                project={project}
                plans={plans}
                step={step}
                number={at + 1}
                building={building}
                acts={plan.state === "building" || plan.state === "built" ? acts : undefined}
              />
            ),
          )}
        </ol>
      )}
    </section>
  );
}
