import { call } from "./client.ts";

// Where projects live on this computer (answered by the prototype's server).
export interface Folders {
  // The place new projects get their folders under; null until one is set.
  readonly home: string | null;
  // The folder of the project asked for; null where it has none.
  readonly folder: string | null;
  // Whether the project gets a folder once a place for new projects is set.
  readonly waits: boolean;
}

export const readFolders = (project: string | null) =>
  call<Folders>("folders-read", project === null ? {} : { project });
export const setHome = (path: string) => call("folders-home", { path });
export const setFolder = (project: string, path: string) => call("folder-set", { project, path });
// The first lines of a file of the project's folder, and how many lines follow them.
export const readFile = (project: string, path: string) =>
  call<{ readonly path: string; readonly text: string; readonly more: number }>("file-read", {
    project,
    path,
  });
