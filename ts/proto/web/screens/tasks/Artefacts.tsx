import { type Artefact, readArtefact } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { Markdown } from "../../parts/Markdown.tsx";
import { useRemembered } from "../../parts/Memory.tsx";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly artefacts: readonly Artefact[];
}
function ArtefactRow({
  project,
  artefact,
}: {
  readonly project: string;
  readonly artefact: Artefact;
}) {
  const [open, setOpen] = useRemembered(`artefact/${artefact.id}`, false);
  const text = useLoad(
    () => (open ? readArtefact(project, artefact.id) : Promise.resolve(null)),
    [open, project, artefact.id],
    "The artefact did not load",
  );
  return (
    <li class="card">
      <button
        type="button"
        class="artefact-name"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {artefact.name}
      </button>
      <span class="meta">
        {artefact.kind} · version {artefact.versions} · {artefact.newest.by} ·{" "}
        <Age at={artefact.newest.at} />
      </span>
      {open &&
        text.data !== null &&
        (artefact.name.endsWith(".md") ? (
          <Markdown text={text.data} />
        ) : (
          <pre class="brief">{text.data}</pre>
        ))}
      <Failure of={text} />
    </li>
  );
}
// A task's artefacts; a name opens the newest version as text.
export function Artefacts({ project, artefacts }: Props) {
  return (
    <section>
      <h3>Artefacts</h3>
      {artefacts.length === 0 ? (
        <p class="meta">No artefacts yet. A session or a person adds them to this task.</p>
      ) : (
        <ul class="cards">
          {artefacts.map((artefact) => (
            <ArtefactRow key={artefact.id} project={project} artefact={artefact} />
          ))}
        </ul>
      )}
    </section>
  );
}
