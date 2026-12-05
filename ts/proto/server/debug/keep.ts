import { appendFile, mkdir, rename } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { debugProject, debugRules } from "./name.ts";
import type { Traced } from "./types.ts";

// Outside the repository, beside the person's chats: what a session read and thought holds her
// words.
const FOLDER = join(
  process.env["XDG_CACHE_HOME"] ?? join(homedir(), ".cache"),
  "lodge-prototype",
  "debug",
);
const traceFile = (project: string) => join(FOLDER, `${debugProject(project)}.jsonl`);
const rulesFile = (rules: string) => join(FOLDER, `instructions-${debugRules(rules)}.md`);

// What the models did for each chat, one file a project with one entry a line, and each
// instruction text a turn ran under, once.
export const debugKeep = {
  async of(project: string): Promise<Traced[]> {
    const file = Bun.file(traceFile(project));
    if (!(await file.exists())) return [];
    return (await file.text())
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line) as Traced);
  },
  async add(project: string, entry: Traced) {
    const file = traceFile(project);
    await mkdir(FOLDER, { recursive: true });
    await appendFile(file, `${JSON.stringify(entry)}\n`);
  },
  async move(from: string, to: string) {
    await rename(traceFile(from), traceFile(to)).catch(() => undefined);
  },
  async rules(rules: string): Promise<string | null> {
    const file = Bun.file(rulesFile(rules));
    return (await file.exists()) ? file.text() : null;
  },
  async saveRules(rules: string, text: string) {
    const file = rulesFile(rules);
    await mkdir(FOLDER, { recursive: true });
    if (!(await Bun.file(file).exists())) await Bun.write(file, text);
  },
};
export type DebugKeep = typeof debugKeep;
