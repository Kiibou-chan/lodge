import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Context } from "../../server/builds/checks/context.ts";
import type { BuildJournal } from "../../server/builds/journal.ts";
import type { ChatEvent, Fresh } from "../../server/chats/types.ts";
import type { BuildEntry } from "../../shared/build.ts";

export const at = "2026-01-01T00:00:00.000Z";
export const project = "seed-shelf";
export const run = "build-1";
export const call = (id: string, event: Fresh): ChatEvent => ({ id, at, ...event });
export const began = call(run, { kind: "call", by: "session", tool: "build", step: "row" });

export async function scratch<T>(work: (path: string) => Promise<T>): Promise<T> {
  const path = await mkdtemp(join(tmpdir(), "lodge-builds-"));
  try {
    return await work(path);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
}

export function checkpoint(
  folder: string,
  files: readonly string[],
  kind: Context["point"]["point"] = "tests",
): Context {
  const point: Context["point"] = {
    at,
    kind: "checkpoint",
    id: "c1",
    point: kind,
    thing: kind === "step" ? null : "sortSeeds",
    own: false,
    files,
    answers: {},
    round: 1,
  };
  return {
    project,
    folder,
    point,
    entries: [point],
    shape: [],
    unchecked: [],
    earlierPoints: [],
    earlierTests: [],
    testCommand: null,
    row: { name: "Sort seeds", text: "Sort the seed shelf.", shows: "Seeds are sorted." },
    contract: [],
    later: [],
    earlier: [],
    records: [],
    answers: [],
    rules: [],
    before: [],
  };
}

export function memoryJournal(initial: readonly BuildEntry[] = []) {
  const entries = [...initial];
  const loaded: string[] = [];
  const added: string[] = [];
  const journal: BuildJournal = {
    load: async (key) => {
      loaded.push(key);
      return entries.map((entry) => ({ ...entry, run }));
    },
    of: () => entries,
    all: () => entries.map((entry) => ({ ...entry, run })),
    add: async (key, _run, fresh) => {
      added.push(key);
      const entry = { ...fresh, at } as BuildEntry;
      entries.push(entry);
      return entry;
    },
  };
  return { journal, entries, loaded, added };
}
