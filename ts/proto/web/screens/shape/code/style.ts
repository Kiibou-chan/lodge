import {
  type CodeStyle,
  codeStyle,
  FAILS_KEY,
  LANGUAGE_KEY,
  LATER_KEY,
} from "../../../../shared/shapeCode.ts";
import type { ScopeValue } from "../../../api/settings.ts";

// How near a level of the settings is to the place that reads them: its own, a project's, all
// projects', or the default.
const RANK = { own: 0, row: 0, plan: 0, suggestion: 1, project: 1, all: 2, default: 3 } as const;

interface Held {
  readonly value: string | null;
  readonly rank: number;
}
const heldAt = (values: Readonly<Record<string, ScopeValue>>, key: string): Held => {
  const saved = values[key];
  if (!saved) return { value: null, rank: RANK.default };
  return saved.own !== null
    ? { value: saved.own, rank: RANK.own }
    : { value: saved.above.value, rank: RANK[saved.above.from.kind] };
};

// How a project writes the shape of the code: what its settings say, nearest first, and the
// language's own where they say nothing. A template set above the level that sets the language
// belongs to another language, so it does not apply.
export function styleOfSettings(values: Readonly<Record<string, ScopeValue>>): CodeStyle {
  const language = heldAt(values, LANGUAGE_KEY);
  const usable = (held: Held) => (held.rank <= language.rank ? held.value : null);
  return codeStyle(
    language.value,
    usable(heldAt(values, FAILS_KEY)),
    usable(heldAt(values, LATER_KEY)),
  );
}
