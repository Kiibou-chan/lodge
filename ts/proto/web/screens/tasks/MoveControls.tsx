import { moveBack, moveOn, type Step } from "../../api/tasks.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Fold } from "../../parts/Fold.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { sentence } from "../../parts/sentence.ts";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { answered } from "../../state/waiting.ts";

interface Props {
  readonly project: string;
  readonly task: string;
  readonly steps: readonly Step[];
  readonly current: string;
  readonly onMoved?: () => void;
  // What the step has to leave before lodge lets the task move on, where it has not yet.
  readonly lacks?: readonly string[];
}
// The person's own moves of a task: a go, or a send-back with a reason to a step she names.
export function MoveControls({ project, task, steps, current, onMoved, lacks = [] }: Props) {
  const action = useAction("The move was not made");
  const at = steps.findIndex((step) => step.name === current);
  const usual = steps[at]?.onFail ?? null;
  const next = steps[at]?.onPass;
  const earlier = steps.slice(0, Math.max(at, 0)).map((step) => step.name);
  const [picked, setPicked] = useRemembered<string | null>("send-back/step", null);
  // A step chosen before the task moved may no longer lie behind it.
  const stillBehind = picked !== null && (picked === usual || earlier.includes(picked));
  const target = (stillBehind ? picked : null) ?? usual ?? earlier.at(-1) ?? null;
  const moved = async (move: Promise<unknown>) => {
    await answered(move);
    onMoved?.();
  };
  const canGoBack = usual !== null || earlier.length > 0;
  return (
    <div class="move-controls">
      <Button
        variant="primary"
        disabled={action.pending || lacks.length > 0}
        onClick={() => void action.run(() => moved(moveOn(project, task)))}
      >
        {next === undefined || next === "done" ? "Finish the task" : `Move on to ${next}`}
      </Button>
      {lacks.length > 0 && (
        <span class="meta">This step has to leave {lacks.join(" and ")} first.</span>
      )}
      {canGoBack && (
        <Fold name="send-back" class="send-back">
          <summary>Send back</summary>
          <label>
            <span class="label">To step</span>
            <select value={target ?? ""} onChange={(event) => setPicked(event.currentTarget.value)}>
              {usual !== null && <option value={usual}>{sentence(usual)}</option>}
              {earlier
                .filter((name) => name !== usual)
                .map((name) => (
                  <option key={name} value={name}>
                    {sentence(name)}
                  </option>
                ))}
            </select>
          </label>
          <TextForm
            label="Reason"
            submit="Send back"
            action={action}
            onSubmit={(reason) => moved(moveBack(project, task, reason, target))}
          />
        </Fold>
      )}
      <Failure of={action} />
    </div>
  );
}
