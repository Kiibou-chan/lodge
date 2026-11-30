import { labelOf } from "../state/marks.ts";

interface Props {
  readonly projects: readonly string[];
  readonly current: string;
  readonly onChoose: (project: string) => void;
}
export function ProjectChips({ projects, current, onChoose }: Props) {
  return (
    <fieldset class="chips">
      <legend>Project</legend>
      {projects.map((each) => (
        <button
          key={each}
          type="button"
          class={each === current ? "on" : undefined}
          onClick={() => onChoose(each)}
        >
          {labelOf(each)}
        </button>
      ))}
    </fieldset>
  );
}
