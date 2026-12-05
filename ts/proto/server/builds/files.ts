import { constants, lstatSync, realpathSync } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";

export const FILE_BYTES = 256 * 1024;

export const isOutside = (path: string) =>
  isAbsolute(path) || path === ".." || path.startsWith(`..${sep}`);

// A missing file has the location of its nearest existing parent.
function realLocation(path: string): string {
  const missing: string[] = [];
  let at = path;
  for (;;) {
    try {
      return join(realpathSync(at), ...missing.reverse());
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      // A dangling symlink is an entry whose destination could not be resolved.
      if (lstatSync(at, { throwIfNoEntry: false }) !== undefined) throw error;
      const parent = dirname(at);
      if (parent === at) throw error;
      missing.push(basename(at));
      at = parent;
    }
  }
}

export function pathIn(folder: string, asked: unknown): string {
  if (typeof asked !== "string" || asked === "") return "";
  const full = resolve(folder, asked);
  const local = relative(folder, full);
  if (isOutside(local)) return full;
  try {
    const root = realpathSync(folder);
    const resolved = realLocation(full);
    if (isOutside(relative(root, resolved))) return resolved;
  } catch {
    // The activity still carries the path that the tool reported.
  }
  return local || ".";
}

export function canWrite(folder: string, asked: unknown): boolean {
  if (!folder || typeof asked !== "string" || !asked || asked.split(sep).includes(".."))
    return false;
  const full = resolve(folder, asked);
  const local = relative(folder, full);
  if (!local || isOutside(local)) return false;
  try {
    const actual = relative(realpathSync(folder), realLocation(full));
    return actual !== "" && !isOutside(actual);
  } catch {
    return false;
  }
}

export async function missingWorktreeFile(folder: string, path: string): Promise<boolean> {
  if (isOutside(path) || !canWrite(folder, path)) return false;
  try {
    await lstat(resolve(folder, path));
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ENOENT";
  }
}

async function regularPath(folder: string, path: string) {
  if (!folder || !path || isOutside(path) || path.includes("\0")) return null;
  try {
    const root = await realpath(folder);
    if (isOutside(relative(root, resolve(root, path)))) return null;
    const target = await realpath(resolve(root, path));
    return isOutside(relative(root, target)) ? null : { root, target };
  } catch {
    return null;
  }
}

// The opened descriptor is checked before any bytes are read.
export async function readWorktreeFile(folder: string, path: string, bytes = FILE_BYTES) {
  const resolved = await regularPath(folder, path);
  if (resolved === null) return null;
  try {
    const file = await open(
      resolved.target,
      constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW,
    );
    try {
      const actual = await realpath(`/proc/self/fd/${file.fd}`);
      if (isOutside(relative(resolved.root, actual)) || !(await file.stat()).isFile()) return null;
      const buffer = Buffer.alloc(bytes + 1);
      let read = 0;
      while (read < buffer.length) {
        const { bytesRead } = await file.read(buffer, read, buffer.length - read, read);
        if (bytesRead === 0) break;
        read += bytesRead;
      }
      return { text: buffer.toString("utf8", 0, Math.min(bytes, read)), truncated: read > bytes };
    } finally {
      await file.close();
    }
  } catch {
    return null;
  }
}
