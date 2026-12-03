import { JUDGED_CHECKS } from "../../../shared/build.ts";
import { TIMINGS, type Timing, timingKey } from "../../../shared/checkTiming.ts";
import type { ScopeSettings } from "../../api/settings.ts";
import { CHECK_WORDS } from "../build/words.ts";
import { SettingSelect } from "./SettingSelect.tsx";

interface Props {
  readonly read: ScopeSettings;
  readonly project: string | null;
  readonly pending: boolean;
  readonly set: (key: string, value: string | null) => void;
}
const TIMING_WORDS: Readonly<Record<Timing, string>> = {
  tests: "Once a thing's tests are written",
  thing: "Once a thing is written",
  step: "At the end of the step",
  off: "Never",
};
const timingName = (value: string | null) =>
  value === null ? "Default" : (TIMING_WORDS[value as Timing] ?? value);

// The section "Checks": when each check that a model answers runs while a step is built.
export function CheckTimings({ read, project, pending, set }: Props) {
  return (
    <section class="check-timings" data-mount="checks">
      <h2>Checks</h2>
      <p class="meta">
        lodge runs the checks without a model at every checkpoint. The checks a model answers cost
        more, so each runs only when set here.
      </p>
      {JUDGED_CHECKS.map((check) => {
        const value = read.values[timingKey(check)];
        return (
          value && (
            <SettingSelect
              key={check}
              label={CHECK_WORDS[check]}
              value={value}
              choices={TIMINGS}
              name={timingName}
              disabled={pending}
              marked={project !== null}
              onChange={(next) => set(timingKey(check), next)}
            />
          )
        );
      })}
    </section>
  );
}
