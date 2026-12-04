import type { Signal } from "@preact/signals";
import { Palette } from "lucide-preact";
import { sentence } from "../parts/sentence.ts";
import { LOOKS, look, MARKS, preferenceMarks, SCHEMES, scheme } from "../state/prefs.ts";

function Segments<T extends string>(props: {
  readonly name: string;
  readonly values: readonly T[];
  readonly chosen: Signal<T>;
}) {
  return (
    <fieldset class="segments">
      <legend>{props.name}</legend>
      {props.values.map((value) => (
        <button
          key={value}
          type="button"
          class={props.chosen.value === value ? "on" : undefined}
          aria-pressed={props.chosen.value === value}
          onClick={() => {
            props.chosen.value = value;
          }}
        >
          {sentence(value)}
        </button>
      ))}
    </fieldset>
  );
}

// The look and the colour scheme are the person's choice, kept in the browser. The switch stands in
// the rail, so that it lies over no page.
export function LookSwitch() {
  return (
    <details class="look-switch">
      <summary aria-label="Look">
        <Palette size={16} aria-hidden="true" />
        <span>Look</span>
      </summary>
      <div class="look-panel">
        <Segments name="Look" values={LOOKS} chosen={look} />
        <Segments name="Colour scheme" values={SCHEMES} chosen={scheme} />
        <Segments name="Preference icons in chats" values={MARKS} chosen={preferenceMarks} />
      </div>
    </details>
  );
}
