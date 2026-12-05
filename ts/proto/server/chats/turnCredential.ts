import { AsyncLocalStorage } from "node:async_hooks";
import { isBuildThread } from "../../shared/building.ts";
import { NOT_IN_BUILD } from "./place.ts";
import { SESSION_TOOLS, type Where } from "./toolList.ts";

export function turnCredential(project: string, thread: string | null) {
  return { project, thread, secret: crypto.randomUUID(), tools: new Set<string>() };
}

export const credentials = new AsyncLocalStorage<ReturnType<typeof turnCredential>>();

export function toolsForTurn(thread: string | null, folder: boolean, list: boolean) {
  const build = isBuildThread(thread);
  const has: Readonly<Record<Where, boolean>> = {
    folder,
    list,
    project: thread === null,
    plan: thread !== null && !build,
    build,
  };
  const wanted = (tool: (typeof SESSION_TOOLS)[number]) =>
    tool.where === undefined || [tool.where].flat().some((where) => has[where]);
  return SESSION_TOOLS.filter(
    (tool) => wanted(tool) && !(build && NOT_IN_BUILD.includes(tool.name)),
  );
}
