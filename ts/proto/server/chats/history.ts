import { startsTurn } from "./instead.ts";
import { type Line, type LogAction, type LogRef, lines, plural } from "./logLines.ts";
import type { ChatEvent } from "./types.ts";
import { undos, wayBack } from "./undo.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;
type Events = readonly ChatEvent[];
// Whether an entry can be undone, why it cannot, or when it was.
type UndoState =
  | { readonly state: "open" }
  | { readonly state: "refused"; readonly why: string }
  | { readonly state: "done"; readonly at: string };
// One thing that was done to a project, as its log lists it.
export interface LogEntry extends Line {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  // Absent for an entry of a kind that has no undo.
  readonly undo?: UndoState;
  // The single changes of a session's turn.
  readonly changes?: readonly LogEntry[];
}

// The calls of a session that change the project; what it asks and proposes changes nothing.
const BY_SESSION: readonly Call["tool"][] = [
  "add",
  "part",
  "parts-withdraw",
  "part-edit",
  "place",
  "part-move",
  "todo",
  "reply",
  "check",
  "built",
];
const NOT_LOGGED: readonly Call["tool"][] = ["respond", "reopen"];
// What a turn's changes come to, by what was done to how many of what.
const TALLIES: readonly (readonly [LogAction, LogRef["kind"], string, string])[] = [
  ["add", "record", "recorded", "record"],
  ["replace", "record", "replaced", "record"],
  ["add", "part", "added", "part"],
  ["change", "part", "changed", "part"],
  ["reorder", "part", "reordered", "part"],
  ["remove", "part", "removed", "part"],
  ["move", "record", "moved", "record"],
  ["move", "point", "moved", "open point"],
  ["add", "todo", "added", "to-do"],
  ["thread", "record", "replied in", "thread"],
];
function tally(changes: readonly LogEntry[]): string {
  const said = TALLIES.flatMap(([action, kind, verb, noun]) => {
    const n = changes.filter((each) => each.action === action && each.about?.kind === kind).length;
    return n === 0 ? [] : [`${verb} ${plural(n, noun)}`];
  });
  if (changes.some((each) => each.runs)) said.push("checked the roadmap");
  const text = said.length > 0 ? said.join(" · ") : `made ${plural(changes.length, "change")}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// A project's log: everything done to it, in the order it was done. What a session changed in one turn is
// one entry that holds its single changes. What an undo wrote is part of the undo's entry. A
// project the prototype cannot write to offers no undo.
export function historyOf(events: Events, writable: boolean): readonly LogEntry[] {
  const made = lines(events);
  const { of, written: undone } = undos(events);
  // The record that takes another one back for a question is part of the entry that asked for it.
  const written = new Set([
    ...undone,
    ...events.flatMap((event) =>
      event.kind === "call" && event.tool === "ask-instead" ? [event.with] : [],
    ),
  ]);
  const undoOf = (event: Call): Pick<LogEntry, "undo"> => {
    const undone = of.get(event.id);
    if (undone) return { undo: { state: "done", at: undone.at } };
    const way = writable ? wayBack(events, event) : { kind: "none" as const };
    if (way.kind === "none") return {};
    return {
      undo: way.kind === "refused" ? { state: "refused", why: way.why } : { state: "open" },
    };
  };
  const entries: LogEntry[] = [];
  let turn: LogEntry[] = [];
  const endTurn = () => {
    const [first] = turn;
    const last = turn.at(-1);
    if (first && last)
      entries.push(
        turn.length === 1
          ? first
          : {
              id: first.id,
              at: last.at,
              by: "session",
              action: "turn",
              verb: tally(turn),
              changes: turn,
            },
      );
    turn = [];
  };
  for (const event of events) {
    // What the person writes ends the session's turn before it.
    if (startsTurn(event)) endTurn();
    const said = made.get(event.id);
    if (event.kind !== "call" || !said || written.has(event.id) || NOT_LOGGED.includes(event.tool))
      continue;
    if (event.by === "session" && !BY_SESSION.includes(event.tool)) continue;
    const entry: LogEntry = {
      id: event.id,
      at: event.at,
      by: event.by,
      ...said,
      ...undoOf(event),
    };
    if (event.by === "session") turn.push(entry);
    else entries.push(entry);
  }
  endTurn();
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => Date.parse(a.entry.at) - Date.parse(b.entry.at) || a.index - b.index)
    .map(({ entry }) => entry);
}
