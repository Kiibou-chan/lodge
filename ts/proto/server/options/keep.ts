import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

// How sessions work that the person switches on or off, as the prototype keeps it between runs.
export interface KeptOptions {
  // Whether a session keeps a list of what it still means to ask.
  readonly askList: boolean;
  // Whether a chat shows what the models did for it: the debug view.
  readonly debug: boolean;
}
export const DEFAULT_OPTIONS: KeptOptions = { askList: true, debug: false };
// Outside the repository, beside the person's chats.
const FOLDER = join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype");
const FILE = join(FOLDER, "options.json");

export const optionKeep = {
  async all(): Promise<KeptOptions> {
    const file = Bun.file(FILE);
    return (await file.exists())
      ? { ...DEFAULT_OPTIONS, ...((await file.json()) as Partial<KeptOptions>) }
      : DEFAULT_OPTIONS;
  },
  async save(options: KeptOptions) {
    await mkdir(FOLDER, { recursive: true });
    await Bun.write(FILE, JSON.stringify(options, null, 1));
  },
};
