import { AsyncLocalStorage } from "node:async_hooks";
import { SESSION_TOOLS } from "./toolList.ts";

export function turnCredential(project: string, thread: string | null) {
  return { project, thread, secret: crypto.randomUUID(), tools: new Set<string>() };
}

export const credentials = new AsyncLocalStorage<ReturnType<typeof turnCredential>>();

export function toolsForTurn(thread: string | null, folder: boolean, list: boolean) {
  const has = { folder, list, project: thread === null, plan: thread !== null };
  return SESSION_TOOLS.filter((tool) => !tool.where || has[tool.where]);
}
