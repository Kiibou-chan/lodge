// A project's log as the time line draws it: each entry with how it is taken back, and the
// entries of the author's that a chat can go back to.
import { isCall, type TakeBackTarget } from "../../shared/planCalls.ts";
import { planningOf } from "../../shared/plans.ts";
import { visible } from "../../shared/takeback.ts";
import type { BackPoint, Timeline, TimelineEntry } from "../../shared/timeline.ts";
import type { LogEntry } from "../chats/history.ts";
import type { ChatEvent } from "../chats/types.ts";

const GATED = ["contract", "plan", "shape"] as const;
const SHORT = 90;

export const lineOf = (entry: LogEntry) =>
  [entry.verb, entry.about ? `“${entry.about.title}”` : "", entry.tail ?? ""]
    .filter((part) => part !== "")
    .join(" ");

// How the thing an event did is taken back with what was built on it; null where it is not.
function targetOf(
  events: readonly ChatEvent[],
  event: ChatEvent | undefined,
): TakeBackTarget | null {
  if (!event || event.kind !== "call") return null;
  if (isCall(event, "built")) return { kind: "build", step: event.step };
  if (isCall(event, "step-ok")) return { kind: "look", step: event.step };
  if (isCall(event, "part-plan")) return { kind: "planning", of: event.part };
  if (!isCall(event, "answer") || !event.accept) return null;
  const asked = events.find((each) => each.id === event.proposal);
  if (!asked || !isCall(asked, "propose")) return null;
  const kind = GATED.find((each) => each === asked.operation);
  return kind ? { kind, of: asked.value } : null;
}

const cut = (text: string) => (text.length > SHORT ? `${text.slice(0, SHORT - 1)}…` : text);

export function timelineOf(
  history: readonly LogEntry[],
  all: readonly ChatEvent[],
  rewindable: readonly string[],
): Timeline {
  const shown = new Set(visible(all).map((event) => event.id));
  const byId = new Map(all.map((event) => [event.id, event]));
  const entries = history.map(
    (entry): TimelineEntry => ({
      id: entry.id,
      at: entry.at,
      by: entry.by,
      text: lineOf(entry),
      // A session's turn is taken back by its single changes.
      target:
        shown.has(entry.id) && entry.changes === undefined
          ? targetOf(all, byId.get(entry.id))
          : null,
      undo: entry.undo?.state === "open",
      gone: byId.has(entry.id) && !shown.has(entry.id),
      changes: (entry.changes ?? []).map((change) => ({
        id: change.id,
        text: lineOf(change),
        target: shown.has(change.id) ? targetOf(all, byId.get(change.id)) : null,
      })),
    }),
  );
  const names = planningOf(all).names;
  const said = (event: ChatEvent) => (event.kind === "message" ? cut(event.text) : "Your answers");
  const back = all.flatMap((event): BackPoint[] => {
    if (!shown.has(event.id) || event.by !== "person") return [];
    const thread = event.thread ?? null;
    const own =
      thread === null
        ? rewindable.includes(event.id)
        : event.kind === "message" || (event.kind === "call" && event.tool === "respond");
    if (!own) return [];
    const chat = thread === null ? "Project chat" : `Planning of “${names.get(thread) ?? ""}”`;
    return [{ id: event.id, at: event.at, thread, chat, text: said(event) }];
  });
  return { entries, back };
}
