import {
  type AgentKind,
  AmbiguousRef,
  byCodePoint,
  isDay,
  isStamp,
  orderInstant,
  resolve,
  type Snapshot,
  workItemKind,
} from "#core";
import type { Held, Projects, Store } from "./ports.ts";
import { presentHeld } from "./present-held.ts";
import type { StartWaitReason } from "./start-items.ts";
import { readChecked, type Wiring } from "./state.ts";
import { waitingIn } from "./threads.ts";
import { type WithWork, withWork } from "./work-threads.ts";

export const WaitingKind = {
  HELD: "held draft",
  CONFIRM: "decision to confirm",
  THREAD: "thread",
  START: "start",
  STARTED: "started",
} as const;
interface WaitingAbout {
  readonly id: string;
  readonly title: string | null;
}
// The task a work item is or belongs to.
interface WaitingTask {
  readonly id: string;
  readonly title: string;
  readonly step: string;
}
interface WaitingAnswer {
  readonly operation: string;
  readonly fields: Readonly<Record<string, string | number | readonly string[]>>;
  // The body fields the person supplies.
  readonly needs: readonly string[];
}
interface WaitingCommon {
  readonly project: string;
  readonly question: string;
  // Empty unless the asker gave options.
  readonly options: readonly string[];
  readonly about: WaitingAbout | null;
  // Null unless the item is about a task or an artefact.
  readonly task: WaitingTask | null;
  readonly by: string;
  readonly at: string;
  readonly answers: readonly WaitingAnswer[];
}
export type WaitingItem =
  | (WaitingCommon & { readonly kind: typeof WaitingKind.HELD; readonly held: number })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.CONFIRM; readonly decision: string })
  | (WaitingCommon & {
      readonly kind: typeof WaitingKind.THREAD;
      readonly thread: string;
      // The session that asked, or null.
      readonly session: string | null;
    })
  | (WaitingStart & { readonly kind: typeof WaitingKind.START; readonly reason: StartWaitReason })
  | (WaitingStart & { readonly kind: typeof WaitingKind.STARTED; readonly session: string });
// A start item: its ID, and the agent kind, starter, and root task of the start.
interface WaitingStart extends WaitingCommon {
  readonly item: string;
  readonly agent: AgentKind;
  readonly starter: string;
  readonly root: string;
}
export interface WaitingSource {
  waitingFor(project: string, person: string): Promise<readonly WaitingItem[]>;
}

function titled(s: Snapshot, id: string): WaitingAbout {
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
async function contextOf(store: Store, state: WithWork, ref: string): Promise<Context> {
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
async function heldItem(
  store: Store,
  state: WithWork,
  project: string,
  h: Held,
): Promise<WaitingItem> {
  const fields = { project, seq: h.seq };
  const common = {
    project,
    by: h.by,
    at: h.at,
    answers: [
      { operation: "approve", fields, needs: [] },
      { operation: "decline", fields, needs: ["reason"] },
    ],
  };
  if (h.kind === "message")
    return {
      ...common,
      ...(await contextOf(store, state, h.ref)),
      kind: WaitingKind.HELD,
      held: h.seq,
      question: h.text ?? "",
    };
  const presented = presentHeld(h);
  const titles =
    presented.kind === "add" ? presented.drafts.map((d) => ("title" in d ? d.title : d.name)) : [];
  return {
    ...common,
    kind: WaitingKind.HELD,
    held: h.seq,
    question: titles.join("; "),
    options: [],
    about: null,
    task: null,
  };
}
function confirmItems(state: WithWork, project: string, person: string): WaitingItem[] {
  const s = state.snapshot;
  return [...state.derived.awaiting]
    .filter(([, people]) => people.includes(person))
    .flatMap(([id]) => {
      const d = s.decisions.get(id);
      if (!d) return [];
      return [
        {
          project,
          kind: WaitingKind.CONFIRM,
          decision: id,
          question: d.title,
          options: [],
          about: titled(s, id),
          task: null,
          by: d.decidedBy,
          at: d.date,
          answers: [{ operation: "confirm", fields: { project, ids: [id] }, needs: ["words"] }],
        },
      ];
    });
}
async function threadItems(store: Store, state: WithWork, project: string): Promise<WaitingItem[]> {
  const items: WaitingItem[] = [];
  for (const t of waitingIn(state).forAuthor) {
    const last = t.messages.at(-1);
    const row = state.work.rows.get(t.id);
    if (!last) continue;
    items.push({
      project,
      kind: WaitingKind.THREAD,
      thread: t.id,
      session: row?.session ?? null,
      question: row ? (t.messages[0] ?? last).text : last.text,
      ...(await contextOf(store, state, t.id)),
      by: last.by,
      at: last.when,
      answers: [
        { operation: "reply", fields: { project, thread: t.id }, needs: ["by", "text", "where"] },
      ],
    });
  }
  return items;
}
// What waits on person in one project: their held drafts, their confirmations, and open threads
// where an agent spoke last, those about work items and the sessions' questions included.
export async function waitingOf(
  w: Wiring,
  project: string,
  person: string,
): Promise<readonly WaitingItem[]> {
  const state = await withWork(w.store, await readChecked(w));
  const held = (await w.store.held()).filter((h) => h.person === person);
  return [
    ...(await Promise.all(held.map((h) => heldItem(w.store, state, project, h)))),
    ...confirmItems(state, project, person),
    ...(await threadItems(w.store, state, project)),
  ];
}
function moment(at: string): number {
  return isStamp(at) || isDay(at) ? orderInstant(at) : Number.POSITIVE_INFINITY;
}
function key(item: WaitingItem): string {
  switch (item.kind) {
    case WaitingKind.HELD:
      return String(item.held).padStart(16, "0");
    case WaitingKind.CONFIRM:
      return item.decision;
    case WaitingKind.THREAD:
      return item.thread;
    case WaitingKind.START:
    case WaitingKind.STARTED:
      return item.item.padStart(16, "0");
  }
}
// Oldest first: the oldest question has waited longest.
export async function waitingAcross(
  projects: Pick<Projects, "names" | "members">,
  sourceFor: (project: string) => Promise<WaitingSource>,
  person: string,
): Promise<readonly WaitingItem[]> {
  const items: WaitingItem[] = [];
  for (const project of await projects.names()) {
    if (!(await projects.members(project)).has(person)) continue;
    items.push(...(await (await sourceFor(project)).waitingFor(project, person)));
  }
  return items.sort(
    (a, b) =>
      moment(a.at) - moment(b.at) ||
      byCodePoint(a.project, b.project) ||
      byCodePoint(a.kind, b.kind) ||
      byCodePoint(key(a), key(b)),
  );
}
