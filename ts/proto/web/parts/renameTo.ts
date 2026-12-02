import { renameProject } from "../api/chat.ts";
import { loadMarks } from "../state/marks.ts";

// Gives a project another name. The name is also its address, so the page moves there.
export async function renameTo(project: string, name: string) {
  const now = (await renameProject(project, name)).project;
  if (now !== project) location.replace(location.pathname.replaceAll(project, now));
  else await loadMarks();
}
