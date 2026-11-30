import { Plus } from "lucide-preact";
import { navigate } from "wouter-preact/use-browser-location";
import { newProject } from "../api/chat.ts";
import { chatPath } from "../parts/taskPaths.ts";
import { useAction } from "../parts/useAction.ts";

// Makes a blank project under a dated name and opens its chat, where its work begins.
interface Props {
  // Drawn as a button with its name, not as the rail's icon.
  readonly labelled?: boolean;
  readonly onMade?: () => void;
}
export function NewProject({ labelled, onMade }: Props) {
  const action = useAction();
  return (
    <button
      type="button"
      class={labelled ? "btn btn-plain" : "new-project"}
      title={action.error ?? "New project: a blank one, opened at its chat"}
      aria-label="New project"
      disabled={action.pending}
      onClick={() =>
        void action.run(async () => {
          const project = await newProject();
          onMade?.();
          navigate(`/${project}${chatPath(project)}`);
        })
      }
    >
      <Plus size={16} aria-hidden="true" />
      {labelled && " New project"}
    </button>
  );
}
