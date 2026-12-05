import { count } from "../../../parts/count.ts";
import { useShape } from "../context.ts";
import type { Stroke } from "./folderLayout.ts";

interface Props {
  readonly stroke: Stroke;
  readonly arrow: string;
  readonly picked: boolean;
  readonly step: boolean;
}
// One line of the map: from a folder or a file to what it uses, as wide as the lines between names
// it stands for are many, with that number beside it.
export function FolderStroke({ stroke, arrow, picked, step }: Props) {
  const { graph } = useShape();
  const end = (id: string) =>
    stroke.line.edge && id === stroke.line.to
      ? (graph.names.get(id)?.bare ?? id)
      : id.slice(id.indexOf(":") + 1);
  const words = `${count(stroke.line.count, "line")} from ${end(stroke.line.from)} to ${end(stroke.line.to)}`;
  const text = String(stroke.line.count);
  const wide = text.length * 7 + 8;
  return (
    <g class="map-line" data-picked={picked || undefined} data-step={step || undefined}>
      <title>{words}</title>
      <path
        class="map-line-ink"
        d={stroke.d}
        style={{ strokeWidth: stroke.width }}
        marker-end={`url(#${arrow})`}
      />
      <rect
        class="map-line-label"
        x={stroke.label.x - wide / 2}
        y={stroke.label.y - 8}
        width={wide}
        height="16"
        rx="8"
      />
      <text
        class="map-line-count"
        x={stroke.label.x}
        y={stroke.label.y}
        text-anchor="middle"
        dominant-baseline="central"
      >
        {text}
      </text>
    </g>
  );
}
