import {
  AmbiguousRef,
  byCodePoint,
  isDay,
  isStamp,
  orderInstant,
  resolve,
  type Snapshot,
} from "#core";
import type { Held, Projects } from "./ports.ts";
import { presentHeld } from "./present-held.ts";
import { readChecked, type State, type Wiring } from "./state.ts";
import { waitingIn } from "./threads.ts";
import { NO_WORK } from "./work-threads.ts";

export const WaitingKind = {
  HELD: "held draft",
  CONFIRM: "decision to confirm",
  THREAD: "thread",
} as const;
interface WaitingAbout {
  readonly id: string;
  readonly title: string | null;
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
  readonly by: string;
  readonly at: string;
  readonly answers: readonly WaitingAnswer[];
}
export type WaitingItem =
  | (WaitingCommon & { readonly kind: typeof WaitingKind.HELD; readonly held: number })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.CONFIRM; readonly decision: string })
  | (WaitingCommon & { readonly kind: typeof WaitingKind.THREAD; readonly thread: string });
interface WaitingSource {
  waitingFor(project: string, person: string): Promise<readonly WaitingItem[]>;
}

function titled(s: Snapshot, id: string): WaitingAbout {
  return { id, title: (s.decisions.get(id) ?? s.entries.get(id))?.title ?? null };
}
function aboutRef(s: Snapshot, ref: string): WaitingAbout | null {
  const thread = s.threads.get(ref);
  if (thread) return titled(s, thread.about);
  try {
    const id = resolve(s, ref);
    return id === null ? null : titled(s, id);
  } catch (error) {
    if (error instanceof AmbiguousRef) return null;
    throw error;
  }
}
function heldItem(s: Snapshot, project: string, h: Held): WaitingItem {
  const fields = { project, seq: h.seq };
  const common = {
    project,
    options: [],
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
      kind: WaitingKind.HELD,
      held: h.seq,
      question: h.text ?? "",
      about: aboutRef(s, h.ref),
    };
  const presented = presentHeld(h);
  const titles =
    presented.kind === "add" ? presented.drafts.map((d) => ("title" in d ? d.title : d.name)) : [];
  return {
    ...common,
    kind: WaitingKind.HELD,
    held: h.seq,
    question: titles.join("; "),
    about: null,
  };
}
function confirmItems(state: State, project: string, person: string): WaitingItem[] {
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
          by: d.decidedBy,
          at: d.date,
          answers: [{ operation: "confirm", fields: { project, ids: [id] }, needs: ["words"] }],
        },
      ];
    });
}
function threadItems(state: State, project: string): WaitingItem[] {
  return waitingIn({ ...state, work: NO_WORK }).forAuthor.flatMap((t) => {
    const last = t.messages.at(-1);
    if (!last) return [];
    return [
      {
        project,
        kind: WaitingKind.THREAD,
        thread: t.id,
        question: last.text,
        options: [],
        about: titled(state.snapshot, t.about),
        by: last.by,
        at: last.when,
        answers: [
          { operation: "reply", fields: { project, thread: t.id }, needs: ["by", "text", "where"] },
        ],
      },
    ];
  });
}
// What waits on person in one project: their held drafts, their confirmations, and open threads where an agent spoke last.
export async function waitingOf(
  w: Wiring,
  project: string,
  person: string,
): Promise<readonly WaitingItem[]> {
  const state = await readChecked(w);
  const held = (await w.store.held()).filter((h) => h.person === person);
  return [
    ...held.map((h) => heldItem(state.snapshot, project, h)),
    ...confirmItems(state, project, person),
    ...threadItems(state, project),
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
