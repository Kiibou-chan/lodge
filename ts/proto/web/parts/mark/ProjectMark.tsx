import { Layers } from "lucide-preact";
import { markOf } from "../../state/marks.ts";
import { derivedHue, HUES, ICONS } from "./choices.ts";

interface Props {
  // A project's name, or null for all projects.
  readonly project: string | null;
  readonly small?: boolean;
}
// What stands for a project beside its name: its icon when one is set, its first two letters
// otherwise, on the project's colour. All projects together have a plain mark.
export function ProjectMark({ project, small }: Props) {
  const size = small ? 12 : 16;
  if (project === null)
    return (
      <span class={`mark plain${small ? " small" : ""}`} aria-hidden="true">
        <Layers size={size} />
      </span>
    );
  const mark = markOf(project);
  const Icon = mark.icon === null ? undefined : ICONS[mark.icon];
  return (
    <span
      class={`mark${small ? " small" : ""}`}
      style={{ "--mark-hue": HUES[mark.hue ?? derivedHue(project)] }}
      aria-hidden="true"
    >
      {Icon ? <Icon size={size} /> : project.slice(0, 2)}
    </span>
  );
}
