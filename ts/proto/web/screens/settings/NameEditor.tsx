import { useState } from "preact/hooks";
import { renameProject } from "../../api/chat.ts";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { useAction } from "../../parts/useAction.ts";
import { labelOf, loadMarks } from "../../state/marks.ts";

// Gives a project another name. The name is also its address, so the page moves there.
export function NameEditor({ project }: { readonly project: string }) {
  const action = useAction("The project was not renamed");
  const current = labelOf(project);
  const [name, setName] = useState(current);
  const wanted = name.trim();
  const rename = () =>
    void action.run(async () => {
      const now = (await renameProject(project, wanted)).project;
      if (now !== project) location.replace(location.pathname.replaceAll(project, now));
      else await loadMarks();
    });
  return (
    <form
      class="name-editor"
      onSubmit={(event) => {
        event.preventDefault();
        rename();
      }}
    >
      <label>
        <span class="label">Project name</span>
        <input type="text" value={name} onInput={(event) => setName(event.currentTarget.value)} />
      </label>
      <Button type="submit" disabled={action.pending || wanted === "" || wanted === current}>
        Rename
      </Button>
      <p class="meta">The address changes too, and the old address keeps working.</p>
      <Failure of={action} />
    </form>
  );
}
