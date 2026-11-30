import { ALL } from "./scope.ts";

const KEY = "lodge.recent";

// The scopes the person had open, the latest first; a project name, or the word for all projects.
export function recentScopes(): readonly string[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return Array.isArray(stored) ? stored.filter((each) => typeof each === "string") : [];
  } catch {
    return [];
  }
}
export function noteOpened(scope: string | null): void {
  const name = scope ?? ALL;
  const rest = recentScopes().filter((each) => each !== name);
  localStorage.setItem(KEY, JSON.stringify([name, ...rest]));
}
