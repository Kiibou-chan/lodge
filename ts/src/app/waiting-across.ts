import { byCodePoint, isDay, isStamp, orderInstant } from "#core";
import { reversibility } from "./act-apply.ts";
import { contextOf, heldItem, titled } from "./held-items.ts";
import type { Projects, Store } from "./ports.ts";
import { readChecked, type Wiring } from "./state.ts";
import { waitingIn } from "./threads.ts";
import { type WaitingItem, WaitingKind, type WaitingSource } from "./waiting-model.ts";
import { type WithWork, withWork } from "./work-threads.ts";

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
    ...(await Promise.all(
      held.map(async (h) =>
        heldItem(w.store, state, project, h, await reversibility(w.acts ?? {}, h)),
      ),
    )),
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
    case WaitingKind.GO:
    case WaitingKind.FLAG:
      return item.task?.id ?? "";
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
