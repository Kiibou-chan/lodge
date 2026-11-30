import { signal } from "@preact/signals";
import type { Held, WaitingItem } from "../api/types.ts";
import { listHeld, listWaiting } from "../api/waiting.ts";

const POLL_MS = 10_000;

export const items = signal<readonly WaitingItem[]>([]);
export const loaded = signal(false);
export const loadError = signal<string | null>(null);
// What a held item holds, by `heldKey`; the waiting list itself carries only a summary line.
export const heldDetails = signal<ReadonlyMap<string, Held>>(new Map());

export const heldKey = (project: string, seq: number) => `${project}#${seq}`;

async function readHeld(list: readonly WaitingItem[]): Promise<ReadonlyMap<string, Held>> {
  const projects = new Set(list.filter((i) => i.kind === "held draft").map((i) => i.project));
  const details = new Map<string, Held>();
  for (const project of projects)
    for (const held of await listHeld(project)) details.set(heldKey(project, held.seq), held);
  return details;
}

async function refresh(): Promise<void> {
  try {
    const list = await listWaiting();
    heldDetails.value = await readHeld(list);
    items.value = list;
    loadError.value = null;
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : String(error);
  } finally {
    loaded.value = true;
  }
}

// Runs an answer, then reads the list again so the answered item leaves it.
export async function answered(pending: Promise<unknown>): Promise<void> {
  await pending;
  await refresh();
}

export function startPolling(): () => void {
  void refresh();
  const id = setInterval(() => void refresh(), POLL_MS);
  return () => clearInterval(id);
}
