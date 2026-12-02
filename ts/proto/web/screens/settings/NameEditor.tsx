import { useState } from "preact/hooks";
import { Button } from "../../parts/Button.tsx";
import { Failure } from "../../parts/Failure.tsx";
import { renameTo } from "../../parts/renameTo.ts";
import { useAction } from "../../parts/useAction.ts";
import { labelOf } from "../../state/marks.ts";

// Gives a project another name.
export function NameEditor({ project }: { readonly project: string }) {
  const action = useAction("The project was not renamed");
  const current = labelOf(project);
  const [name, setName] = useState(current);
  const wanted = name.trim();
  const rename = () => void action.run(() => renameTo(project, wanted));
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
