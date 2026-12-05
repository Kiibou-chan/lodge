import { useState } from "preact/hooks";
import { Link } from "wouter-preact";
import { type Plan, type Planning, planOn } from "../../../shared/plans.ts";
import {
  acceptStep,
  type Building,
  sendBack,
  startBuilding,
  stopBuilding,
} from "../../api/builds.ts";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Failure } from "../../parts/Failure.tsx";
import { StepBar } from "../../parts/RunSteps.tsx";
import { clock, stamp } from "../../parts/stamp.ts";
import { planningPath } from "../../parts/taskPaths.ts";
import { useAction } from "../../parts/useAction.ts";
import type { ChatView } from "../chat/view.ts";
import { heldWords } from "../roadmap/roadmapWords.ts";
import { NOT_LIVE, NoFolder, StartAll } from "./BuildStart.tsx";
import { PlanMore } from "./PlanMore.tsx";
import { type StepActs, StepRow } from "./StepRow.tsx";
import { SubRow } from "./SubRow.tsx";
import { useBuilding } from "./useBuilding.ts";
import { builtSteps, planWords } from "./words.ts";

interface Props {
  readonly project: string;
  // Everything planned in the project, since a row may come after a row of another plan.
  readonly planning: Planning;
  readonly plan: Plan;
  readonly onChanged: () => void;
  // The one step to show, on that step's own page; without it every row.
  readonly only?: string;
  // Whether the place around the board says how far the plan is already.
  readonly bare?: boolean;
}
const BAR = { built: "done", building: "doing", look: "doing", asks: "doing" } as const;

interface RowsProps extends Pick<Props, "project" | "planning" | "plan"> {
  readonly only?: string | undefined;
  readonly building: Building | null;
  readonly acts?: StepActs | undefined;
  readonly plain?: boolean;
}
// The rows of a plan in order: each step, and each subpart with the rows of its own plan in it.
function Rows(props: RowsProps) {
  const { project, planning, plan, only, building, acts, plain } = props;
  return (
    <ol class="steps">
      {plan.steps.map((step, at) => {
        if (only !== undefined && step.id !== only) return null;
        const inner = step.sub ? planOn(planning.plans, step.id) : undefined;
        return step.sub ? (
          <SubRow
            key={step.id}
            project={project}
            step={step}
            number={at + 1}
            planning={planning}
            plain={plain === true}
          >
            {inner && inner.steps.length > 0 && <Rows {...props} plan={inner} only={undefined} />}
          </SubRow>
        ) : (
          <StepRow
            key={step.id}
            project={project}
            plans={planning.plans}
            names={planning.names}
            step={step}
            number={at + 1}
            building={building}
            acts={acts}
            plain={plain === true}
          />
        );
      })}
    </ol>
  );
}

// The rows of a plan in order, without anything to press: as a proposal shows them.
export function StepList({ chat, plan }: { readonly chat: ChatView; readonly plan: Plan }) {
  return (
    <Rows
      project={chat.project}
      planning={chat.planning}
      plan={plan}
      building={null}
      plain={plan.steps.every((each) => each.state === "draft")}
    />
  );
}

// One part's plan: how far it is, what the person does next about it, and its steps in order,
// each with how its building stands. While a builder works the page follows it.
export function PlanBoard({ project, planning, plan, onChanged, only, bare }: Props) {
  const action = useAction("The builder was not started or stopped");
  const live = plan.state === "building";
  const { building, reload } = useBuilding(project, live, onChanged);
  // Counts what was taken back here, so that the earlier runs read again.
  const [turn, setTurn] = useState(0);
  const changed = () => {
    setTurn((n) => n + 1);
    reload();
    onChanged();
  };
  const done = async (change: Promise<unknown>) => {
    await change;
    reload();
    onChanged();
  };
  const held = planning.heldBy(plan.part);
  const acts: StepActs = {
    action,
    build: (step) => done(startBuilding(project, step)),
    back: (step, text) => done(sendBack(project, step, text)),
    accept: (step) => done(acceptStep(project, step)),
    stop: (step) => done(stopBuilding(project, step)),
    changed,
    held: held !== null,
  };
  // The steps builders build under this plan, in its subparts as well.
  const steps = builtSteps(planning.plans, plan);
  const ready = steps.filter((step) => step.state === "ready");
  const yours = steps.filter((step) => step.state === "asks" || step.state === "look");
  const running = building?.runs.find((run) => steps.some((step) => step.id === run.step));
  const here = running && steps.find((step) => step.id === running.step);
  const going = steps.some((step) => step.state !== "draft");
  return (
    <section class="plan-board" data-state={plan.state}>
      <p class="plan-stands">
        {!bare && <strong>{planWords(planning, plan).text}</strong>}
        {going && plan.state === "building" && (
          <StepBar
            steps={steps.map((step) => ({
              text: step.id,
              state: BAR[step.state as keyof typeof BAR] ?? "todo",
            }))}
          />
        )}
        {plan.state === "planning" && !bare && (
          <span class="meta">
            The session works out this plan in the chat, and asks you its open points.{" "}
            <Link href={planningPath(project, plan.of)}>Open the chat</Link>
          </span>
        )}
        {plan.state === "proposed" && (
          <span class="meta">
            {count(plan.steps.filter((step) => step.state === "draft").length, "row")} proposed.{" "}
            {!bare && <Link href={planningPath(project, plan.of)}>Answer in the chat</Link>}
          </span>
        )}
        {yours.length > 0 && (
          <span class="meta" data-tone="question">
            {count(yours.length, "step")} {yours.length === 1 ? "waits" : "wait"} for you
          </span>
        )}
      </p>
      {going && plan.state === "building" && building && (
        <div class="plan-build">
          {here ? (
            <>
              <span data-tone="go">
                A builder has been working on “{here.name}” since{" "}
                <time dateTime={running?.since} title={stamp(running?.since ?? "")}>
                  {clock(running?.since ?? "")}
                </time>
              </span>
              <Button
                disabled={action.pending}
                onClick={() => void action.run(() => done(stopBuilding(project, null)))}
              >
                Stop every builder
              </Button>
            </>
          ) : !building.live ? (
            <span class="meta">{NOT_LIVE}</span>
          ) : building.folder === null ? (
            <NoFolder project={project} />
          ) : building.going && yours.length > 0 && ready.length === 0 ? (
            <span class="meta">The builder continues once you have answered.</span>
          ) : ready.length > 0 && held ? (
            <span class="meta" data-tone="flag">
              {heldWords(held)}
            </span>
          ) : ready.length > 0 ? (
            <StartAll
              pending={action.pending}
              onStart={() => void action.run(() => done(startBuilding(project, null)))}
            />
          ) : (
            yours.length === 0 && <span class="meta">No step is ready to build yet.</span>
          )}
          <Failure of={action} />
        </div>
      )}
      {only === undefined && (
        <PlanMore
          project={project}
          plan={plan}
          building={building}
          onChanged={changed}
          turn={turn}
        />
      )}
      {plan.leaves.length > 0 && plan.state === "proposed" && (
        <p class="meta">This plan leaves out {count(plan.leaves.length, "entry", "entries")}.</p>
      )}
      {plan.steps.length === 0 ? (
        plan.state !== "planning" && <p class="meta">This plan has no steps.</p>
      ) : (
        <Rows
          project={project}
          planning={planning}
          plan={plan}
          only={only}
          building={building}
          acts={plan.state === "building" || plan.state === "built" ? acts : undefined}
        />
      )}
    </section>
  );
}
