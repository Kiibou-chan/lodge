export const boardPath = (project: string) => `/board/${encodeURIComponent(project)}`;
export const taskPath = (project: string, task: string) => `${boardPath(project)}/${task}`;
// The project chat, which belongs to the project and no task.
export const CHAT = "chat";
export const chatPath = (project: string) => `${boardPath(project)}/${CHAT}`;
