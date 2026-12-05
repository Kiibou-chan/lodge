import type { RoadmapInfo } from "../../../shared/roadmaps.ts";
import { roadmapName } from "./roadmapWords.ts";

interface Props {
  readonly roadmaps: readonly RoadmapInfo[];
  readonly shown: string;
  readonly onShow: (roadmap: string) => void;
}
// The project's roadmaps, one of them shown. Nothing where the project has only its features.
export function RoadmapPicker({ roadmaps, shown, onShow }: Props) {
  if (roadmaps.length < 2) return null;
  return (
    <fieldset class="segments roadmap-picker">
      <legend class="label">Roadmaps</legend>
      {roadmaps.map((each) => (
        <button
          key={each.id}
          type="button"
          class={shown === each.id ? "on" : undefined}
          aria-pressed={shown === each.id}
          onClick={() => onShow(each.id)}
        >
          {roadmapName(each)}
        </button>
      ))}
    </fieldset>
  );
}
