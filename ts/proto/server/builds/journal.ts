import { appendFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { BuildEntry, Fresh } from "../../shared/build.ts";

// Outside the repository, beside the chats: what a builder read and ran is the author's project.
const FOLDER = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "builds",
);
type Kept = BuildEntry & { readonly run: string };

// What every build of each project did, one file a project with one entry a line, read once and
// then held.
export function buildJournal(folder = FOLDER) {
  const held = new Map<string, Kept[]>();
  const fileOf = (project: string) => join(folder, `${project}.jsonl`);
  const load = async (project: string) => {
    const known = held.get(project);
    if (known) return known;
    const file = Bun.file(fileOf(project));
    const kept = (await file.exists())
      ? (await file.text())
          .split("\n")
          .filter((line) => line !== "")
          .map((line) => JSON.parse(line) as Kept)
      : [];
    held.set(project, kept);
    return kept;
  };
  return {
    load,
    // The entries of one build, in order; empty before `load`.
    of: (project: string, run: string): readonly BuildEntry[] =>
      (held.get(project) ?? []).filter((entry) => entry.run === run),
    // Every entry of a project, in order; empty before `load`.
    all: (project: string): readonly Kept[] => held.get(project) ?? [],
    async add(project: string, run: string, fresh: Fresh): Promise<BuildEntry> {
      const entry = { ...fresh, at: new Date().toISOString(), run } as Kept;
      (await load(project)).push(entry);
      await mkdir(folder, { recursive: true });
      await appendFile(fileOf(project), `${JSON.stringify(entry)}\n`);
      return entry;
    },
  };
}
export type BuildJournal = ReturnType<typeof buildJournal>;
