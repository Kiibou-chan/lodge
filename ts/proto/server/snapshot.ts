import { randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

const writes = new Map<string, Promise<void>>();

async function replace(file: string, text: string) {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${randomUUID()}.part`;
  const handle = await open(temporary, "wx", 0o600);
  try {
    try {
      await handle.writeFile(text, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
  } finally {
    await rm(temporary, { force: true });
  }
}

export function snapshot<T>(name: string, defaults: T) {
  const folder = process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache");
  const file = join(folder, "lodge-prototype", name);
  return {
    async read(): Promise<T> {
      try {
        return JSON.parse(await readFile(file, "utf8")) as T;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaults;
        throw new Error(
          `Could not read ${basename(file)}. Check the saved file at ${file} before restarting.`,
          { cause: error },
        );
      }
    },
    async save(value: T) {
      const text = JSON.stringify(value, null, 1);
      const pending = (writes.get(file) ?? Promise.resolve())
        .catch(() => undefined)
        .then(() => replace(file, text));
      writes.set(file, pending);
      try {
        await pending;
      } finally {
        if (writes.get(file) === pending) writes.delete(file);
      }
    },
  };
}
