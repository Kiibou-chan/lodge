import type { Line } from "../../../../shared/shapeMap.ts";
import type { Stroke } from "../boxes/layout.ts";
import { useShape } from "../context.ts";
import { press } from "../press.ts";

interface Props {
  readonly stroke: Stroke;
  // The lines it stands for: one, or every line of a trunk.
  readonly lines: readonly Line[];
  readonly arrow: string;
  readonly picked: boolean;
  readonly step: boolean;
}
// One stroke of the map. Pressing a line picks it; pressing a trunk picks the name it leads to.
export function MapStroke({ stroke, lines, arrow, picked, step }: Props) {
  const { graph, setPick } = useShape();
  const bare = (key: string) => graph.names.get(key)?.bare ?? key;
  const first = lines[0];
  if (!first) return null;
  const many = lines.length > 1;
  const words = many
    ? `${lines.length} lines to ${bare(first.to)}`
    : `${bare(first.from)} ${first.how} ${bare(first.to)}`;
  return (
    // biome-ignore lint/a11y/useSemanticElements: SVG has no button element.
    <g
      class="map-line"
      data-picked={picked || undefined}
      data-step={step || undefined}
      data-back={lines.some((line) => line.back) || undefined}
      role="button"
      tabIndex={0}
      aria-label={words}
      {...press(() =>
        setPick(
          many
            ? { kind: "name", key: first.to }
            : { kind: "line", from: first.from, to: first.to, words: first.how },
        ),
      )}
    >
      <title>{words}</title>
      <path class="map-line-hit" d={stroke.d} />
      <path
        class="map-line-ink"
        d={stroke.d}
        marker-start={stroke.head === "start" ? `url(#${arrow})` : undefined}
        marker-end={stroke.head === "end" ? `url(#${arrow})` : undefined}
      />
    </g>
  );
}
