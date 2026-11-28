import { lstat, open, readdir, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

// A transcript above `largest` bytes is not read, and the usage is unknown; so too when a session
// has more subagent transcripts than `files`, or all its transcripts pass `total` bytes.
export interface TranscriptBounds {
  readonly largest: number;
  readonly files: number;
  readonly total: number;
}
const BOUNDS: TranscriptBounds = {
  largest: 64 * 1024 * 1024,
  files: 500,
  total: 256 * 1024 * 1024,
};
const CHUNK = 64 * 1024;

// Reads at most largest + 1 bytes, and only from a regular file: the path is looked at first (a
// link not followed unless follow), then opened for reading and checked again on the opened file,
// which must be the file looked at; so neither a swap after the look nor the size it had when looked
// at decides what or how much is read. A FIFO swapped in between the look and the open blocks the
// open, until Claude Code ends the hook.
async function readBounded(path: string, largest: number, follow: boolean) {
  const seen = follow ? await stat(path) : await lstat(path);
  if (!seen.isFile()) return null;
  const file = await open(path, "r");
  try {
    const opened = await file.stat();
    if (!opened.isFile() || opened.dev !== seen.dev || opened.ino !== seen.ino) return null;
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (length <= largest) {
      const chunk = new Uint8Array(Math.min(CHUNK, largest + 1 - length));
      const { bytesRead } = await file.read(chunk, 0, chunk.length, null);
      if (bytesRead === 0) break;
      chunks.push(chunk.subarray(0, bytesRead));
      length += bytesRead;
    }
    return length > largest ? null : Buffer.concat(chunks);
  } finally {
    await file.close();
  }
}
// Claude Code keeps a subagent's transcript at <session>/subagents/<agent>.jsonl beside the
// session's own <session>.jsonl. Only regular files are read, and no link is followed.
async function subagentFiles(main: string, bounds: TranscriptBounds, spent: number) {
  const folder = join(main.slice(0, -".jsonl".length), "subagents");
  try {
    if (!(await lstat(folder)).isDirectory()) return [];
  } catch {
    return [];
  }
  const names = (await readdir(folder, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".jsonl"))
    .map((entry) => entry.name)
    .sort();
  if (names.length > bounds.files) return null;
  const files: Uint8Array[] = [];
  let total = spent;
  for (const name of names) {
    const bytes = await readBounded(join(folder, name), bounds.largest, false);
    if (bytes === null) return null;
    total += bytes.length;
    if (total > bounds.total) return null;
    files.push(bytes);
  }
  return files;
}
// The session's transcript, then its subagents' transcripts by name; null when any cannot be
// read within the bounds, so that a partial total never passes for the whole.
export async function readTranscripts(
  path: string,
  home: string,
  bounds: TranscriptBounds = BOUNDS,
): Promise<readonly string[] | null> {
  if (!path.endsWith(".jsonl")) return null;
  const absolute = path.startsWith("~/") ? join(home, path.slice(2)) : path;
  if (!isAbsolute(absolute)) return null;
  try {
    const main = await readBounded(absolute, bounds.largest, true);
    if (main === null || main.length > bounds.total) return null;
    const agents = await subagentFiles(absolute, bounds, main.length);
    if (agents === null) return null;
    const decoder = new TextDecoder("utf-8");
    return [main, ...agents].map((bytes) => decoder.decode(bytes));
  } catch {
    return null;
  }
}
