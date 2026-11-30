import { useState } from "preact/hooks";
import { type Artefact, readArtefact } from "../../api/tasks.ts";
import { Age } from "../../parts/Age.tsx";
import { useAction } from "../../parts/useAction.ts";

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
  const [text, setText] = useState<string | null>(null);
  const action = useAction();
  const toggle = () =>
    text === null
      ? void action.run(async () => setText(await readArtefact(project, artefact.id)))
      : setText(null);
  return (
    <li class="card">
      <button type="button" class="artefact-name" aria-expanded={text !== null} onClick={toggle}>
        {artefact.name}
      </button>
      <span class="meta">
        {artefact.kind} · version {artefact.versions} · {artefact.newest.by} ·{" "}
        <Age at={artefact.newest.at} />
      </span>
      {text !== null && <pre class="brief">{text}</pre>}
      {action.error && <p class="error">{action.error}</p>}
    </li>
  );
}
// A task's artefacts; a name opens the newest version as text.
export function Artefacts({ project, artefacts }: Props) {
  return (
    <section>
      <h3>Artefacts</h3>
      {artefacts.length === 0 ? (
        <p class="meta">Nothing uploaded yet.</p>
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
