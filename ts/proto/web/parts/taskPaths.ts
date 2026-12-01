export const boardPath = (project: string) => `/board/${encodeURIComponent(project)}`;
export const taskPath = (project: string, task: string) => `${boardPath(project)}/${task}`;
export const logPath = (project: string) => `/log/${encodeURIComponent(project)}`;
// The project's chat, which belongs to the project and no task; it has a place of its own.
export const chatPath = (project: string) => `/chat/${encodeURIComponent(project)}`;
