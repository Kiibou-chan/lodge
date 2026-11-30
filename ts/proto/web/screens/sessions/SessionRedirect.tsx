import { Redirect } from "wouter-preact";
import { readSession } from "../../api/sessions.ts";
import { Failure } from "../../parts/Failure.tsx";
import { chatPath, taskPath } from "../../parts/taskPaths.ts";
import { useLoad } from "../../parts/useLoad.ts";

interface Props {
  readonly project: string;
  readonly id: string;
}
// A session has no page of its own: its address leads to its task, or to the project chat.
export function SessionRedirect({ project, id }: Props) {
  const loaded = useLoad(() => readSession(project, id), [project, id], "The session did not load");
  if (loaded.error) return <Failure of={loaded} page />;
  if (!loaded.data) return null;
  const { task } = loaded.data;
  return <Redirect to={task ? taskPath(project, task.id) : chatPath(project)} replace />;
}
