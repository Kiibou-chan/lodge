import {
  isWorkItemId,
  parseWorkThreads,
  strip,
  type Thread,
  ThreadState,
  workItemKind,
} from "#core";
import type { ActStamp } from "./act-model.ts";
import { Forbidden, NotFound } from "./errors.ts";
import type { Actor, PublishOutcome, Store, WorkThreadRow } from "./ports.ts";
import { ownTask } from "./session-rules.ts";
import { resolveRef, type State, type Wiring } from "./state.ts";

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
// Refuse a session's thread write about a work item other than its own task, the tasks it
// created under it, the artefacts of those, and itself; records and any other actor are not limited here.
export async function sessionMayWriteAbout(
  store: Store,
  actor: Actor,
  about: string,
): Promise<void> {
  const session = actor.kind === "agent" ? actor.session : null;
  if (session === null || workItemKind(about) === null || about === session.id) return;
  const item = await store.workItem(about);
  const task =
    item && isWorkItemId("a", item.id) && item.parent ? await store.workItem(item.parent) : item;
  if (task && isWorkItemId("k", task.id) && ownTask(actor, task, task.creator)) return;
  throw new Forbidden(
    `session ${session.id} writes threads only about its task ${session.task}, the tasks it created under it, their artefacts, and itself`,
  );
}
// Write thread, its text content, as a work-item thread over the stored text state read, its
// new message written by the actor's session if any; options count only when it opens the thread.
export function publishWork(
  w: Wiring,
  state: WithWork,
  thread: Thread,
  content: string,
  message: string,
  approves: number | null,
  options: readonly string[] | null,
  stamp?: ActStamp,
): Promise<PublishOutcome> {
  return w.store.publishWorkThread(
    {
      id: thread.id,
      about: thread.about,
      base: state.work.rows.get(thread.id)?.text ?? null,
      text: content,
      messages: thread.messages.length,
      session: w.actor.kind === "agent" ? (w.actor.session?.id ?? null) : null,
      options,
    },
    message,
    approves,
    stamp,
  );
}

// The task owning a work-item thread, or null for a plain session thread.
export async function taskOf(store: Store, about: string): Promise<string | null> {
  const item = await store.workItem(about);
  return workItemKind(about) === "task" ? about : (item?.parent ?? null);
}
