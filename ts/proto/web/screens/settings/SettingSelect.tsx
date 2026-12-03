import type { ScopeValue } from "../../api/settings.ts";
import { aboveWords, fromWords } from "./sessionWords.ts";

interface Props {
  readonly label: string;
  readonly value: ScopeValue;
  readonly choices: readonly string[];
  readonly name: (value: string | null) => string;
  readonly disabled: boolean;
  // Null clears the value at this scope.
  readonly onChange: (value: string | null) => void;
  // Whether this scope is a project, which marks the values it sets itself.
  readonly marked: boolean;
}
// One setting at one scope: its own value, or "As above" with what holds above and where that
// was set.
export function SettingSelect({ label, value, choices, name, disabled, onChange, marked }: Props) {
  return (
    <label class="setting-select">
      <span class="label">{label}</span>
      <select
        value={value.own ?? ""}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.value || null)}
      >
        <option value="">{aboveWords(value.above, name)}</option>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {name(choice)}
          </option>
        ))}
      </select>
      {value.own !== null && marked ? (
        <span class="setting-own">Set for this project</span>
      ) : (
        value.own === null && <span class="meta">Set {fromWords(value.above.from)}</span>
      )}
    </label>
  );
}
