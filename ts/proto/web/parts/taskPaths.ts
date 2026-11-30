export const boardPath = (project: string) => `/board/${encodeURIComponent(project)}`;
export const taskPath = (project: string, task: string) => `${boardPath(project)}/${task}`;
