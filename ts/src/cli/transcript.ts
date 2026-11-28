import { readFile, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

export async function readTranscript(path: string, home: string): Promise<string | null> {
  const absolute = path.startsWith("~/") ? join(home, path.slice(2)) : path;
  if (!isAbsolute(absolute)) return null;
  try {
    if (!(await stat(absolute)).isFile()) return null;
    return new TextDecoder("utf-8").decode(await readFile(absolute));
  } catch {
    return null;
  }
}
