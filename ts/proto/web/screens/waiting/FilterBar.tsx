import type { Choice } from "./filters.ts";

interface Props {
  readonly name: string;
  readonly choices: readonly Choice[];
  readonly chosen: string | null;
  readonly onChoose: (value: string | null) => void;
}
// Shown once there is more than one of the thing to choose between.
export function FilterBar({ name, choices, chosen, onChoose }: Props) {
  if (choices.length < 2) return null;
  return (
    <fieldset class="chips">
      <legend>{name}</legend>
      <button
        type="button"
        class={chosen === null ? "on" : undefined}
        onClick={() => onChoose(null)}
      >
        All
      </button>
      {choices.map((choice) => (
        <button
          key={choice.value}
          type="button"
          class={chosen === choice.value ? "on" : undefined}
          aria-pressed={chosen === choice.value}
          onClick={() => onChoose(chosen === choice.value ? null : choice.value)}
        >
          {choice.label} <span class="count">{choice.count}</span>
        </button>
      ))}
    </fieldset>
  );
}
