import { useState } from "preact/hooks";
import { moveBack, moveOn, type Step } from "../../api/tasks.ts";
import { Button } from "../../parts/Button.tsx";
import { TextForm } from "../../parts/TextForm.tsx";
import { useAction } from "../../parts/useAction.ts";
import { answered } from "../../state/waiting.ts";

interface Props {
  readonly project: string;
  readonly task: string;
  readonly steps: readonly Step[];
  readonly current: string;
  readonly onMoved?: () => void;
}
// The person's own moves of a task: a go, or a send-back with a reason to a step she names.
export function MoveControls({ project, task, steps, current, onMoved }: Props) {
  const action = useAction();
  const at = steps.findIndex((step) => step.name === current);
  const usual = steps[at]?.onFail ?? null;
  const earlier = steps.slice(0, Math.max(at, 0)).map((step) => step.name);
  const [picked, setPicked] = useState<string | null>(null);
  const target = picked ?? usual ?? earlier.at(-1) ?? null;
  const moved = async (move: Promise<unknown>) => {
    await answered(move);
    onMoved?.();
  };
  const canGoBack = usual !== null || earlier.length > 0;
  return (
    <div class="move-controls">
      <Button
        variant="primary"
        disabled={action.pending}
        onClick={() => void action.run(() => moved(moveOn(project, task)))}
      >
        Go
      </Button>
      {canGoBack && (
        <details class="send-back">
          <summary>Send back</summary>
          <label>
            <span class="label">To step</span>
            <select value={target ?? ""} onChange={(event) => setPicked(event.currentTarget.value)}>
              {usual !== null && <option value={usual}>{usual}</option>}
              {earlier
                .filter((name) => name !== usual)
                .map((name) => (
                  <option key={name} value={name}>
                    {name}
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
        </details>
      )}
      {action.error && <p class="error">{action.error}</p>}
    </div>
  );
}
