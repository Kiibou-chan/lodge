import { parseWorkThreads, strip, type Thread, ThreadState, workItemKind } from "#core";
import { NotFound } from "./errors.ts";
import type { Store, WorkThreadRow } from "./ports.ts";
import { resolveRef, type State } from "./state.ts";

interface WorkThreads {
  readonly rows: ReadonlyMap<string, WorkThreadRow>;
  readonly threads: ReadonlyMap<string, Thread>;
  readonly titles: ReadonlyMap<string, string>;
}
// A state with the threads about work items; a stored text that does not parse is left out
// and listed with the problems read.
export interface WithWork extends State {
  readonly work: WorkThreads;
}
// No work-item threads, for a reader that knows only record threads.
export const NO_WORK: WorkThreads = { rows: new Map(), threads: new Map(), titles: new Map() };
export async function withWork(store: Store, state: State): Promise<WithWork> {
  const rows = await store.workThreads(),
    { threads, problems } = parseWorkThreads(rows, state.snapshot.people),
    titles = new Map<string, string>();
  for (const thread of threads.values()) {
    if (thread.state !== ThreadState.OPEN || titles.has(thread.about)) continue;
    const item = await store.workItem(thread.about);
    if (item) titles.set(thread.about, item.title);
  }
  return {
    ...state,
    read: problems.length
      ? { ...state.read, unrecorded: [...state.read.unrecorded, ...problems] }
      : state.read,
    work: { rows: new Map(rows.map((row) => [row.id, row])), threads, titles },
  };
}
// The record or work item ref names.
export async function subjectOf(store: Store, state: State, ref: string): Promise<string> {
  const id = strip(ref).toLowerCase(),
    kind = workItemKind(id);
  if (kind === null) return resolveRef(state, ref);
  if (!(await store.workItem(id))) throw new NotFound(`no ${kind} named ${id}`);
  return id;
}
