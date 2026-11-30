import { readSteps, readTask } from "../../../api/tasks.ts";
import type { GoItem } from "../../../api/types.ts";
import { Failure } from "../../../parts/Failure.tsx";
import { useLoad } from "../../../parts/useLoad.ts";
import { MoveControls } from "../../tasks/MoveControls.tsx";

// The same moves as on the task's page: a go, or a send-back with a reason.
export function GoAnswer({ item }: { readonly item: GoItem }) {
  const project = item.project;
  const id = item.task?.id ?? "";
  const loaded = useLoad(
    async () => {
      const view = await readTask(project, id);
      return { view, steps: await readSteps(project, view.task.kind) };
    },
    [project, id],
    "The task did not load",
  );
  if (loaded.error) return <Failure of={loaded} />;
  if (!loaded.data?.view.workflow) return null;
  return (
    <div class="answer">
      <MoveControls
        project={project}
        task={id}
        steps={loaded.data.steps}
        current={loaded.data.view.workflow.position.step}
      />
    </div>
  );
}
