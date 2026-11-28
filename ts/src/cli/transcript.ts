import { once } from "node:events";
import { constants, createReadStream, fstat as fstatCallback } from "node:fs";
import { lstat, readdir } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";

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
const fstat = promisify(fstatCallback);

// Reads at most largest + 1 bytes from the opened file, checked as a regular file once open, so
// neither the size it had when looked at nor what it grew to since decides how much is read.
async function readBounded(path: string, largest: number, follow: boolean) {
  const flags = constants.O_RDONLY | constants.O_NONBLOCK | (follow ? 0 : constants.O_NOFOLLOW);
  // Node and Bun take numeric flags here; the type declares only the string ones.
  const options = { flags: flags as unknown as string, end: largest, highWaterMark: CHUNK };
  const stream = createReadStream(path, options);
  try {
    const [fd] = (await once(stream, "open")) as [number];
    if (!(await fstat(fd)).isFile()) return null;
    const chunks: Uint8Array[] = [];
    let length = 0;
    for await (const chunk of stream as AsyncIterable<Buffer>) {
      chunks.push(chunk);
      length += chunk.length;
    }
    return length > largest ? null : Buffer.concat(chunks);
  } finally {
    stream.destroy();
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
