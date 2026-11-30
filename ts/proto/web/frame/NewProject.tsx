import { Plus } from "lucide-preact";
import { navigate } from "wouter-preact/use-browser-location";
import { newProject } from "../api/chat.ts";
import { Failure } from "../parts/Failure.tsx";
import { chatPath } from "../parts/taskPaths.ts";
import { useAction } from "../parts/useAction.ts";
import { loadMarks } from "../state/marks.ts";

// Makes a blank project under a dated name and opens its chat, where its work begins.
interface Props {
  // Drawn as a button with its name, not as the rail's icon.
  readonly labelled?: boolean;
  readonly onMade?: () => void;
}
export function NewProject({ labelled, onMade }: Props) {
  const action = useAction("The project was not created");
  return (
    <>
      <button
        type="button"
        class={labelled ? "btn btn-plain" : "new-project"}
        title="New project"
        aria-label="New project"
        disabled={action.pending}
        onClick={() =>
          void action.run(async () => {
            const project = await newProject();
            await loadMarks();
            onMade?.();
            navigate(`/${project}${chatPath(project)}`);
          })
        }
      >
        <Plus size={16} aria-hidden="true" />
        {labelled && " New project"}
      </button>
      <Failure of={action} />
    </>
  );
}
