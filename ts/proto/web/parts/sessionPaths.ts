// Where a session chip leads: the address resolves to the page of the session's task, or to the
// project chat.
export const sessionPath = (project: string, id: string) =>
  `/session/${encodeURIComponent(project)}/${id}`;
