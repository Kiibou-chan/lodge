import { signal } from "@preact/signals";
import { showRecord } from "../api/records.ts";
import { readTask } from "../api/tasks.ts";

// The titles of records and tasks an ID stands for, read once each. The server has no operation
// that answers several IDs with their titles, so each is read by itself.
const titles = signal<ReadonlyMap<string, string>>(new Map());
const asked = new Set<string>();
const name = (project: string, id: string) => `${project}/${id}`;

const READS: Readonly<Record<string, (project: string, id: string) => Promise<string>>> = {
  d: async (project, id) => (await showRecord(project, id)).level1.title,
  s: async (project, id) => (await showRecord(project, id)).level1.title,
  k: async (project, id) => (await readTask(project, id)).task.title,
};

// The title, or null while it is not known; read while a component draws, this draws it again
// once the title arrives.
export const titleOf = (project: string, id: string) => titles.value.get(name(project, id)) ?? null;

export function wantTitle(project: string, id: string): void {
  const read = id[1] === "-" ? READS[id[0] ?? ""] : undefined;
  const key = name(project, id);
  if (!read || asked.has(key)) return;
  asked.add(key);
  read(project, id).then(
    (title) => {
      titles.value = new Map(titles.value).set(key, title);
    },
    () => undefined,
  );
}
