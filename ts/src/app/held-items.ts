import { AmbiguousRef, resolve, type Snapshot, workItemKind } from "#core";
import type { Held, Store } from "./ports.ts";
import { presentHeld } from "./present-held.ts";
import type { WaitingAbout, WaitingItem, WaitingTask } from "./waiting-model.ts";
import { WaitingKind } from "./waiting-model.ts";
import type { WithWork } from "./work-threads.ts";

export function titled(s: Snapshot, id: string): WaitingAbout {
  return { id, title: (s.decisions.get(id) ?? s.entries.get(id))?.title ?? null };
}
interface Context {
  readonly about: WaitingAbout | null;
  readonly task: WaitingTask | null;
  readonly options: readonly string[];
}
async function taskOf(store: Store, id: string): Promise<WaitingTask | null> {
  let item = await store.workItem(id);
  if (item && workItemKind(id) === "artefact" && item.parent)
    item = await store.workItem(item.parent);
  return item && item.step !== null ? { id: item.id, title: item.title, step: item.step } : null;
}
async function workContext(store: Store, state: WithWork, id: string): Promise<Context> {
  const title = state.work.titles.get(id) ?? (await store.workItem(id))?.title ?? null;
  return { about: { id, title }, task: await taskOf(store, id), options: [] };
}
// What ref, a thread or the subject of a new one, is about.
export async function contextOf(store: Store, state: WithWork, ref: string): Promise<Context> {
  const s = state.snapshot,
    work = state.work.threads.get(ref);
  if (work)
    return {
      ...(await workContext(store, state, work.about)),
      options: state.work.rows.get(ref)?.options ?? [],
    };
  if (workItemKind(ref) !== null) return workContext(store, state, ref);
  const thread = s.threads.get(ref);
  if (thread) return { about: titled(s, thread.about), task: null, options: [] };
  try {
    const id = resolve(s, ref);
    return { about: id === null ? null : titled(s, id), task: null, options: [] };
  } catch (error) {
    if (error instanceof AmbiguousRef) return { about: null, task: null, options: [] };
    throw error;
  }
}
export async function heldItem(
  store: Store,
  state: WithWork,
  project: string,
  h: Held,
  reversible: string | null,
): Promise<WaitingItem> {
  const fields = { project, seq: h.seq };
  const decline = { operation: "decline", fields, needs: ["reason"] };
  const common = {
    project,
    by: h.by,
    at: h.at,
    kind: WaitingKind.HELD,
    held: h.seq,
    state: h.state,
    answers: [
      { operation: "approve", fields, needs: [] },
      ...(reversible === null ? [decline] : []),
    ],
  };
  if (h.kind === "message")
    return {
      ...common,
      ...(await contextOf(store, state, h.ref)),
      question: h.text ?? "",
    };
  const presented = presentHeld(h);
  if (presented.kind === "act")
    return {
      ...common,
      ...(presented.task === null
        ? { about: null, task: null, options: [] }
        : await workContext(store, state, presented.task)),
      question: `${presented.act} for ${presented.person}, ${presented.status}: ${presented.words}`,
    };
  const titles =
    presented.kind === "add" ? presented.drafts.map((d) => ("title" in d ? d.title : d.name)) : [];
  return {
    ...common,
    question: titles.join("; "),
    options: [],
    about: null,
    task: null,
  };
}
