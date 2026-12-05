import { randomUUID } from "node:crypto";

const active = new Map<string, Map<string, { token: string; abort: AbortController }>>();

export function openBuild(project: string, run: string) {
  const token = randomUUID();
  const abort = new AbortController();
  const runs = active.get(project) ?? new Map();
  active.set(project, runs);
  runs.set(run, { token, abort });
  return {
    token,
    close() {
      abort.abort();
      if (runs.get(run)?.token !== token) return;
      runs.delete(run);
      if (runs.size === 0) active.delete(project);
    },
  };
}

export function requireBuild(project: string, run: string, token: unknown) {
  const build = active.get(project)?.get(run);
  if (typeof token !== "string" || build?.token !== token)
    throw new Error("This build is no longer active. Reload the page.");
  return build.abort.signal;
}
