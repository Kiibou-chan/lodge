import { serverUrl } from "#core";
import type { FolderSettings, RunnerConfig } from "./config.ts";

export type FolderPick =
  | { readonly kind: "folder"; readonly folder: string }
  | { readonly kind: "refused"; readonly reason: "unknown-project" | "folder-mismatch" | "busy" };

// The first free mapped folder whose `.lodge.toml` names this runner's server and the project.
export async function pickFolder(
  config: RunnerConfig,
  project: string,
  busy: (folder: string) => boolean,
  settings: FolderSettings,
): Promise<FolderPick> {
  const folders = Object.hasOwn(config.projects, project) ? config.projects[project] : undefined;
  if (!Array.isArray(folders) || folders.length === 0)
    return { kind: "refused", reason: "unknown-project" };
  const free = folders.filter((folder) => !busy(folder));
  if (free.length === 0) return { kind: "refused", reason: "busy" };
  const server = serverUrl(config.server);
  for (const folder of free) {
    const found = await settings(folder);
    if (
      found !== null &&
      server !== null &&
      serverUrl(found.server) === server &&
      found.project === project
    )
      return { kind: "folder", folder };
  }
  return { kind: "refused", reason: "folder-mismatch" };
}
