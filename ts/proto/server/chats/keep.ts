import { mkdir, readdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { Rows } from "../rows.ts";
import type { KeptLog } from "./log.ts";

// A chat of a project made in the prototype, with the project's rows, as a file keeps it.
export interface KeptChat {
  readonly project: string;
  readonly label: string | null;
  readonly log: KeptLog;
  readonly rows: Rows;
}

// Outside the repository: what the person writes in a chat is hers and is never checked in.
const defaultFolder = () =>
  join(process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"), "lodge-prototype", "chats");
const BYTES = "$bytes";
// JSON has no bytes, so a row's bytes are written as text under a key of their own.
// A buffer turns itself into a list of numbers before this is asked, so it reads the holder.
function pack(this: Record<string, unknown>, key: string, value: unknown) {
  const raw = this[key];
  return raw instanceof Uint8Array ? { [BYTES]: Buffer.from(raw).toString("base64") } : value;
}
const unpack = (_: string, value: unknown) => {
  const text = (value as Record<string, unknown> | null)?.[BYTES];
  return typeof text === "string" ? new Uint8Array(Buffer.from(text, "base64")) : value;
};

// The chats kept between runs of the prototype, one file each.
export function chatKeep(folder = defaultFolder()) {
  const written = new Map<string, string>();
  return {
    async save(chat: KeptChat) {
      const text = JSON.stringify(chat, pack);
      if (written.get(chat.project) === text) return;
      await mkdir(folder, { recursive: true });
      // Written beside the file and moved over it, so that a read never finds half a file.
      const file = join(folder, `${chat.project}.json`);
      await Bun.write(`${file}.part`, text);
      await rename(`${file}.part`, file);
      written.set(chat.project, text);
    },
    async drop(project: string) {
      written.delete(project);
      await rm(join(folder, `${project}.json`), { force: true });
    },
    async all(): Promise<KeptChat[]> {
      const names = await readdir(folder).catch(() => [] as string[]);
      const files = names.filter((name) => name.endsWith(".json")).sort();
      return Promise.all(
        files.map(
          async (name) => JSON.parse(await Bun.file(join(folder, name)).text(), unpack) as KeptChat,
        ),
      );
    },
  };
}
export type ChatKeep = ReturnType<typeof chatKeep>;
