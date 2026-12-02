import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

// Where projects live on this computer, as the prototype keeps it between runs.
export interface KeptFolders {
  // The place new projects get their folders under; null until the person sets one.
  readonly home: string | null;
  // Each project's folder, by the project's name.
  readonly of: Readonly<Record<string, string>>;
  // The projects made before a place for new folders was set.
  readonly waiting: readonly string[];
}
// Outside the repository: a path on the person's computer is hers and is never checked in.
const FOLDER = join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype");
const FILE = join(FOLDER, "folders.json");

export const folderKeep = {
  async all(): Promise<KeptFolders> {
    const file = Bun.file(FILE);
    return (await file.exists())
      ? ((await file.json()) as KeptFolders)
      : { home: null, of: {}, waiting: [] };
  },
  async save(folders: KeptFolders) {
    await mkdir(FOLDER, { recursive: true });
    await Bun.write(FILE, JSON.stringify(folders, null, 1));
  },
};
