import { Link } from "wouter-preact";
import { type Plan, planOn, type Run, type Step, stepsOf } from "../../../shared/plans.ts";
import type { Building } from "../../api/builds.ts";
import { Age } from "../../parts/Age.tsx";
import { Button } from "../../parts/Button.tsx";
import { count } from "../../parts/count.ts";
import { Fold } from "../../parts/Fold.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { Memory } from "../../parts/Memory.tsx";
import { PartNotes } from "../../parts/PartNotes.tsx";
import { Ref } from "../../parts/Ref.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { taskPath } from "../../parts/taskPaths.ts";
import type { Action } from "../../parts/useAction.ts";
import { BuildLink } from "../build/BuildLink.tsx";
import { needWords } from "../run/words.ts";
import { MoreMenu, type Taken } from "../takeback/MoreMenu.tsx";
import { StepChanges } from "../takeback/StepChanges.tsx";
import { StepRunWith } from "./StepRunWith.tsx";
import { namedIn, STEP_WORDS } from "./words.ts";

// What the person can do to a step that is being built.
export interface StepActs {
  readonly action: Action;
  readonly build: (step: string) => Promise<unknown>;
  readonly back: (step: string, text: string) => Promise<unknown>;
  readonly accept: (step: string) => Promise<unknown>;
  readonly stop: (step: string) => Promise<unknown>;
  // Told once something of the step is taken back.
  readonly changed: () => void;
  // Whether a rework holds the building of the plan's part, so that no step of it starts.
  readonly held: boolean;
}
interface Props {
  readonly project: string;
  readonly plans: readonly Plan[];
  // The names of every part and row, for what the step needs.
  readonly names: ReadonlyMap<string, string>;
  readonly step: Step;
  readonly number: number;
  readonly building: Building | null;
  // Absent where the list only shows the steps, as in a proposal.
  readonly acts?: StepActs | undefined;
  // Whether the list says how its steps stand already, as a proposal does.
  readonly plain?: boolean;
}

// The states in which a step shows all of itself until the person folds it: those she has
// something to read or do in.
const OPEN: readonly Step["state"][] = ["draft", "building", "asks", "look"];
// The states in which she can still say what a step is built with.
const BEFORE_BUILT: readonly Step["state"][] = ["draft", "waits", "ready"];

type Report = Extract<Run, { text: string; files: readonly string[] }>;
const isReport = (run: Run): run is Report => "files" in run;

// What the builder of a step last reported, with the files it wrote.
function LastReport({ step }: { readonly step: Step }) {
  const report = step.runs.findLast(isReport);
  if (!report) return null;
  // A report the person has yet to act on is open; one of a step that is done is folded.
  return (
    <Fold name={`report/${step.state}`} open={step.state !== "built"} class="step-report">
      <summary class="label">
        {report.kind === "built"
          ? "The builder's report"
          : report.kind === "asks"
            ? "The builder asks"
            : "The builder stopped"}{" "}
        · <Age at={report.at} ago />
        {report.files.length > 0 && ` · ${count(report.files.length, "file")} written`}
      </summary>
      <Markdown text={report.text} />
      {report.files.length > 0 && <p class="meta">Written: {report.files.join(", ")}</p>}
    </Fold>
  );
}

// One step of a plan: what it builds, how one sees that it is built, what it comes after, and
// once it has the go how its building stands, with what the person can do about it.
export function StepRow({ project, plans, names, step, number, building, acts, plain }: Props) {
  // A step that only the shape of the code holds back says so.
  const shapeless =
    step.state === "waits" &&
    planOn(plans, step.under)?.shape.state !== "accepted" &&
    step.needs.every((need) => (stepsOf(plans).get(need.on)?.state ?? "built") === "built");
  const words = shapeless
    ? { text: "Waits for the shape of the code", done: true as const, tone: undefined }
    : STEP_WORDS[step.state];
  const all = stepsOf(plans);
  const running = building?.runs.find((run) => run.step === step.id) ?? null;
  // A builder that works in this step's part holds its other steps back.
  const partBusy = building?.runs.some((run) => all.get(run.step)?.part === step.part) === true;
  // What it needs: a row by its place in its plan, with how far that row is where it is waited for.
  const needs = step.needs.map((need) => {
    const row = namedIn(plans, step.under, need.on);
    const name = row?.text ?? names.get(need.on) ?? need.on;
    const holds = need.of === "built" ? (row?.holds ?? null) : null;
    return { id: need.on, text: need.of === "built" ? name : needWords(name, need.of), holds };
  });
  const sent = step.runs.findLast((run) => run.kind === "back");
  const accepted = step.state !== "draft";
  const busy = acts?.action.pending === true || partBusy;
  const built = step.runs.some((run) => run.kind === "built");
  const looked = step.look && step.runs.at(-1)?.kind === "accepted";
  const things: Taken[] = [
    ...(built ? [{ what: { kind: "build", step: step.id } as const, name: "the build" }] : []),
    ...(looked ? [{ what: { kind: "look", step: step.id } as const, name: "your look" }] : []),
    { what: { kind: "row", step: step.id }, name: "the row" },
  ];
  return (
    <li class="step" data-state={step.state}>
      <Memory at={`step/${step.id}`}>
        <Fold name={`step/${step.state}`} open={plain === true || OPEN.includes(step.state)}>
          <summary class="step-head">
            <span class="part-number">{number}</span>
            {step.task ? (
              <Link class="step-name" href={taskPath(project, step.task)}>
                {step.name}
              </Link>
            ) : (
              <span class="step-name">{step.name}</span>
            )}
            <span class="tag">Step</span>
            {step.look && step.state !== "built" && step.state !== "look" && (
              <span class="tag" title="You look at what was built before the steps after it start.">
                You look at it first
              </span>
            )}
            {!plain && (
              <span
                class="step-chip"
                data-tone={words.tone}
                data-done={words.done ? "" : undefined}
              >
                {words.text}
              </span>
            )}
          </summary>
          <div class="step-body">
            <p>{step.text}</p>
            <p class="meta">Done when: {step.shows}</p>
            <p class="step-after meta">
              Needs:
              {needs.length === 0 && " nothing"}
              {needs.map((each) => (
                <span key={each.id} data-open={each.holds !== null && accepted ? "" : undefined}>
                  {each.text}
                  {each.holds !== null && accepted && `, ${each.holds}`}
                </span>
              ))}
            </p>
            {step.records.length > 0 && (
              <p class="step-builds meta">
                Builds:
                {step.records.map((id) => (
                  <Ref key={id} project={project} id={id} />
                ))}
              </p>
            )}
            <PartNotes notes={step.notes} />
            {!plain && !running && BEFORE_BUILT.includes(step.state) && (
              <StepRunWith project={project} step={step} />
            )}
            {running && (
              <p class="step-running" data-tone="go">
                {running.status}
                {acts && (
                  <Button
                    disabled={acts.action.pending}
                    onClick={() => void acts.action.run(() => acts.stop(step.id))}
                  >
                    Stop the builder
                  </Button>
                )}
              </p>
            )}
            {sent && step.state !== "built" && !running && sent === step.runs.at(-1) && (
              <p class="meta">You wrote: “{sent.text}”</p>
            )}
            {step.state !== "draft" && !running && <LastReport step={step} />}
            {acts && built && !running && <StepChanges project={project} step={step.id} />}
            <BuildLink project={project} step={step} />
            {acts && !running && (
              <div class="step-acts">
                {step.state === "ready" && !acts.held && (
                  <Button
                    disabled={busy}
                    onClick={() => void acts.action.run(() => acts.build(step.id))}
                  >
                    Build this step
                  </Button>
                )}
                {step.state === "look" && (
                  <Button
                    variant="primary"
                    disabled={acts.action.pending}
                    onClick={() => void acts.action.run(() => acts.accept(step.id))}
                  >
                    Accept the step
                  </Button>
                )}
                {step.state === "asks" && (
                  <TextForm
                    label="Your answer to the builder"
                    submit="Send the answer"
                    action={acts.action}
                    primary
                    onSubmit={(text) => acts.back(step.id, text)}
                  />
                )}
                {(step.state === "look" || step.state === "built") && (
                  <Fold name="back" class="send-back">
                    <summary>Send the step back</summary>
                    <TextForm
                      label="What to change"
                      submit="Send back"
                      action={acts.action}
                      onSubmit={(text) => acts.back(step.id, text)}
                    />
                  </Fold>
                )}
                <MoreMenu project={project} things={things} onChanged={acts.changed} />
              </div>
            )}
          </div>
        </Fold>
      </Memory>
    </li>
  );
}
