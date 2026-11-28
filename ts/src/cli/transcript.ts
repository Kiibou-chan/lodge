import { readFile, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

// A transcript above this many bytes is not read, and its usage is unknown.
const LARGEST = 64 * 1024 * 1024;

export async function readTranscript(
  path: string,
  home: string,
  largest: number = LARGEST,
): Promise<string | null> {
  if (!path.endsWith(".jsonl")) return null;
  const absolute = path.startsWith("~/") ? join(home, path.slice(2)) : path;
  if (!isAbsolute(absolute)) return null;
  try {
    const found = await stat(absolute);
    if (!found.isFile() || found.size > largest) return null;
    const bytes = await readFile(absolute);
    if (bytes.length > largest) return null;
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return null;
  }
}
