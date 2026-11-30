import { Circle, CircleCheck, CircleDot } from "lucide-preact";

interface Step {
  readonly text: string;
  readonly state: string;
}
const ICONS = { done: CircleCheck, doing: CircleDot } as const;
const iconOf = (state: string) => (state === "done" || state === "doing" ? ICONS[state] : Circle);

// The steps a session set itself as a bar, one segment per step.
export function StepBar({ steps }: { readonly steps: readonly Step[] }) {
  const done = steps.filter((step) => step.state === "done").length;
  return (
    <span class="step-bar" role="img" aria-label={`${done} of ${steps.length} steps done`}>
      {steps.map((step) => (
        <span key={step.text} data-state={step.state} />
      ))}
    </span>
  );
}

// The steps a session set itself, as a checklist with the one it is at marked.
export function RunSteps({ steps }: { readonly steps: readonly Step[] }) {
  return (
    <ol class="run-steps">
      {steps.map((step) => {
        const Icon = iconOf(step.state);
        return (
          <li key={step.text} data-state={step.state}>
            <Icon size={15} aria-hidden="true" />
            <span>{step.text}</span>
          </li>
        );
      })}
    </ol>
  );
}
