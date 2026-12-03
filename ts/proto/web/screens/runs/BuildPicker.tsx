import type { BuildRun } from "../../../shared/runCompare.ts";
import { buildName } from "./compareWords.ts";

interface Props {
  readonly builds: readonly BuildRun[];
  readonly a: string | null;
  readonly b: string | null;
  readonly onPick: (a: string, b: string) => void;
}
// Which two builds of a step stand beside each other, where it had more than two.
export function BuildPicker({ builds, a, b, onPick }: Props) {
  const side = (legend: string, chosen: string | null, pick: (run: string) => void) => (
    <fieldset class="chips">
      <legend>{legend}</legend>
      {builds.map((build) => (
        <button
          key={build.run}
          type="button"
          class={chosen === build.run ? "on" : undefined}
          aria-pressed={chosen === build.run}
          onClick={() => pick(build.run)}
        >
          {buildName(builds, build.run)}
        </button>
      ))}
    </fieldset>
  );
  return (
    <div class="cost-tools">
      {side("Left", a, (run) => onPick(run, b ?? run))}
      {side("Right", b, (run) => onPick(a ?? run, run))}
    </div>
  );
}
