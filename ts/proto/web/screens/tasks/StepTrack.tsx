import type { Step } from "../../api/tasks.ts";
import { sentence } from "../../parts/sentence.ts";

interface Props {
  readonly steps: readonly Step[];
  readonly current: string;
  // How often the task has entered each step.
  readonly entries: Readonly<Record<string, number>>;
}
// The steps of a task's workflow in order, with the one it is at.
export function StepTrack({ steps, current, entries }: Props) {
  return (
    <ol class="step-track" aria-label="Workflow steps">
      {steps.map((step) => {
        const times = entries[step.name] ?? 0;
        const state = step.name === current ? "current" : times > 0 ? "passed" : "ahead";
        return (
          <li
            key={step.name}
            data-state={state}
            aria-current={state === "current" ? "step" : undefined}
          >
            {sentence(step.name)}
            {times > 1 && <span class="times"> ×{times}</span>}
          </li>
        );
      })}
      <li data-state={current === "done" ? "current" : "ahead"}>Done</li>
    </ol>
  );
}
