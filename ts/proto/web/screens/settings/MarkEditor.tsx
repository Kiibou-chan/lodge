import { derivedHue, HUES, ICONS } from "../../parts/mark/choices.ts";
import { ProjectMark } from "../../parts/mark/ProjectMark.tsx";
import { useAction } from "../../parts/useAction.ts";
import { markOf, setMark } from "../../state/marks.ts";

// Sets what stands for a project: its initials or an icon, on a colour.
export function MarkEditor({ project }: { readonly project: string }) {
  const action = useAction();
  const mark = markOf(project);
  const hue = mark.hue ?? derivedHue(project);
  const change = (next: Partial<typeof mark>) =>
    void action.run(() => setMark(project, { ...mark, ...next }));
  return (
    <section class="mark-editor">
      <h2>
        <ProjectMark project={project} /> Mark of {project}
      </h2>
      <fieldset class="chips">
        <legend>Shows</legend>
        <button
          type="button"
          class={mark.icon === null ? "on" : undefined}
          onClick={() => change({ icon: null })}
        >
          {project.slice(0, 2)}
        </button>
        {Object.entries(ICONS).map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            class={mark.icon === name ? "on" : undefined}
            aria-label={name}
            onClick={() => change({ icon: name })}
          >
            <Icon size={14} aria-hidden="true" />
          </button>
        ))}
        <button type="button" disabled title="Not in the prototype">
          A picture
        </button>
      </fieldset>
      <fieldset class="chips">
        <legend>Colour</legend>
        {Object.entries(HUES).map(([name, value]) => (
          <button
            key={name}
            type="button"
            class={`swatch${hue === name ? " on" : ""}`}
            style={{ "--mark-hue": value }}
            aria-label={name}
            aria-pressed={hue === name}
            onClick={() => change({ hue: name })}
          />
        ))}
      </fieldset>
      {action.error && <p class="error">{action.error}</p>}
    </section>
  );
}
