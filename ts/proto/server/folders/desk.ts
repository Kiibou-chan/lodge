import { mkdir, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { projectFiles } from "./files.ts";
import type { KeptFolders } from "./keep.ts";

type Body = Readonly<Record<string, unknown>>;
// What a session looked up in a project's folder, as the chat notes it.
type FileLookUp = "file-list" | "file" | "file-search";
interface Deps {
  readonly kept: KeptFolders;
  readonly save: (folders: KeptFolders) => Promise<void>;
  // Told what a session read of a project's folder.
  readonly noted: (project: string, how: FileLookUp, text: string) => void;
}
const isFolder = (path: string) =>
  stat(path).then(
    (about) => about.isDirectory(),
    () => false,
  );
const pathOf = (body: Body) => {
  const path = typeof body["path"] === "string" ? body["path"].trim() : "";
  if (!isAbsolute(path))
    throw new Error(`“${path}” is not a full path. Enter the full path, starting with “/”.`);
  return path;
};
const textOf = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "") throw new Error(`give "${name}" as text`);
  return value;
};
const under = (body: Body) => (typeof body["under"] === "string" ? body["under"] : ".");

// The folder each project lives in. A project made here gets one under the place the person set
// for new projects; any project can be pointed at a folder that exists. The server has no such
// setting yet.
export function folderDesk(deps: Deps) {
  let { home } = deps.kept;
  const of = new Map(Object.entries(deps.kept.of));
  const waiting = new Set(deps.kept.waiting);
  const save = () => deps.save({ home, of: Object.fromEntries(of), waiting: [...waiting] });
  // Makes the folders of the projects that wait for one, once there is a place for them.
  const make = async () => {
    if (home === null) return;
    for (const project of waiting) {
      const path = join(home, project);
      await mkdir(path, { recursive: true });
      of.set(project, path);
    }
    waiting.clear();
  };
  // The folder of a project as a session reads it; a refusal where it has none.
  const folderOf = (project: string) => {
    const folder = of.get(project);
    if (folder === undefined) throw new Error("this project has no folder");
    return folder;
  };
  return {
    has: (project: string) => of.has(project),
    // The folder a project lives in; undefined where it has none.
    folderOf: (project: string) => of.get(project),
    // A project was made here: it gets a folder now, or once a place for folders is set.
    async created(project: string) {
      waiting.add(project);
      await make();
      await save();
    },
    // A project was renamed: its folder stays where it is and goes with it.
    async moved(from: string, to: string) {
      const folder = of.get(from);
      of.delete(from);
      if (folder !== undefined) of.set(to, folder);
      if (waiting.delete(from)) waiting.add(to);
      await save();
    },
    // The desk's answer to one of its operations, or undefined for any other.
    answer(operation: string, body: Body): Promise<unknown> | undefined {
      const project = body["project"] as string;
      switch (operation) {
        case "folders-read":
          return Promise.resolve({
            home,
            folder: of.get(project) ?? null,
            waits: waiting.has(project),
          });
        case "folders-home":
          return (async () => {
            const path = pathOf(body);
            await mkdir(path, { recursive: true });
            home = path;
            await make();
            await save();
            return {};
          })();
        case "folder-set":
          return (async () => {
            const path = pathOf(body);
            if (!(await isFolder(path)))
              throw new Error(`No folder exists at “${path}”. Check the path and try again.`);
            of.set(project, path);
            waiting.delete(project);
            await save();
            return {};
          })();
        case "files-list":
          return projectFiles.list(folderOf(project), under(body)).then((listed) => {
            deps.noted(project, "file-list", under(body) === "." ? "" : under(body));
            return listed;
          });
        case "file-read":
          return projectFiles
            .read(folderOf(project), textOf(body, "path"), Number(body["from"] ?? 1))
            .then((read) => {
              deps.noted(project, "file", read.path);
              return read;
            });
        case "files-search":
          return projectFiles
            .search(folderOf(project), textOf(body, "text"), under(body))
            .then((found) => {
              deps.noted(project, "file-search", textOf(body, "text"));
              return found;
            });
        default:
          return undefined;
      }
    },
  };
}
