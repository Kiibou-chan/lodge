const part = encodeURIComponent;
export const sessionPath = (project: string, id: string) => `/sessions/${part(project)}/${id}`;
// Where a session is launched: on a task, on a project as a chat, or with both still to choose.
export const launchPath = (project?: string, task?: string) =>
  ["/sessions/new", ...(project ? [part(project)] : []), ...(project && task ? [task] : [])].join(
    "/",
  );
