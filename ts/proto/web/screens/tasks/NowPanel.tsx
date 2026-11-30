import type { Step, TaskView, TaskWorkflow } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { sentence } from "../../parts/sentence.ts";
import { MoveControls } from "./MoveControls.tsx";
import { StepTrack } from "./StepTrack.tsx";
import { actorOf, flagWords, movesOnOf } from "./words.ts";

interface Props {
  readonly project: string;
  readonly view: TaskView;
  readonly workflow: TaskWorkflow;
  readonly steps: readonly Step[];
  readonly onMoved: () => void;
}
// What the step is to give and has not yet: artefacts, and lines of its checklist.
function lacks(workflow: TaskWorkflow) {
  return {
    missing: workflow.gives.filter((given) => given.versions.length === 0),
    open: workflow.checklist.filter(
      (line) => line.reported.length === 0 && line.check?.outcome !== "confirmed",
    ),
  };
}
function Missing({ workflow }: { readonly workflow: TaskWorkflow }) {
  const { missing, open } = lacks(workflow);
  if (missing.length === 0 && open.length === 0) return null;
  return (
    <div>
      <dt>Still missing</dt>
      <dd>
        <ul class="missing">
          {missing.map((given) => (
            <li key={given.kind}>a {given.kind}</li>
          ))}
          {open.map((line) => (
            <li key={line.item}>
              {line.item}
              {line.check && <span class="meta"> · lodge checks this: {line.check.reason}</span>}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}
// Where the task stands: its step, who acts now, what moves it on, and the person's own moves.
export function NowPanel({ project, view, workflow, steps, onMoved }: Props) {
  const { position } = workflow;
  const step = steps.find((each) => each.name === position.step);
  const entries = Object.fromEntries(
    steps.map((each) => [each.name, workflow.moves.filter((m) => m.to === each.name).length]),
  );
  return (
    <section class="now" aria-label="Where the task stands">
      <StepTrack steps={steps} current={position.step} entries={entries} />
      <dl class="facts">
        <div>
          <dt>Step</dt>
          <dd>
            <strong>{sentence(position.step)}</strong>
            {position.entry > 1 && `, visit ${position.entry}`} · <Age at={position.since} />
          </dd>
        </div>
        {step && (
          <>
            <div>
              <dt>Acts now</dt>
              <dd>{actorOf(step.acts, view.task)}</dd>
            </div>
            <div>
              <dt>Moves on by</dt>
              <dd>{movesOnOf(step)}</dd>
            </div>
          </>
        )}
        <Missing workflow={workflow} />
      </dl>
      {view.flags.map((flag) => (
        <p key={flag.kind} class="flags">
          {flagWords(flag)}
        </p>
      ))}
      {view.task.state === "open" && (
        <MoveControls
          project={project}
          task={view.task.id}
          steps={steps}
          current={position.step}
          onMoved={onMoved}
          incomplete={lacks(workflow).missing.length + lacks(workflow).open.length > 0}
        />
      )}
    </section>
  );
}
