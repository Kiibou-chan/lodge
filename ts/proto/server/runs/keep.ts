import { appendFile, mkdir, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { RunNote } from "../../shared/runCosts.ts";

// Outside the repository, beside the chats: a rewind of a chat does not take back what was spent.
const FOLDER = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "runs",
);

// The runs of each project that a build's journal does not keep: turns of the chats, checks of
// what a session wrote, and merges. One file a project, one run a line, read once and then held.
export function runKeep(folder = FOLDER) {
  const held = new Map<string, RunNote[]>();
  const fileOf = (project: string) => join(folder, `${project}.jsonl`);
  const load = async (project: string) => {
    const known = held.get(project);
    if (known) return known;
    const file = Bun.file(fileOf(project));
    const kept = (await file.exists())
      ? (await file.text())
          .split("\n")
          .filter((line) => line !== "")
          .map((line) => JSON.parse(line) as RunNote)
      : [];
    held.set(project, kept);
    return kept;
  };
  return {
    load,
    async add(project: string, note: Omit<RunNote, "id" | "at">): Promise<RunNote> {
      const kept = await load(project);
      const run = { ...note, id: `r-${kept.length + 1}`, at: new Date().toISOString() };
      kept.push(run);
      await mkdir(folder, { recursive: true });
      await appendFile(fileOf(project), `${JSON.stringify(run)}\n`);
      return run;
    },
    async move(from: string, to: string) {
      held.delete(from);
      await rename(fileOf(from), fileOf(to)).catch(() => undefined);
    },
  };
}
export type RunKeep = ReturnType<typeof runKeep>;
