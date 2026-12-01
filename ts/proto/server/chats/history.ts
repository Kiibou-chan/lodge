import type { ChatEvent } from "./types.ts";
import { undos, wayBack } from "./undo.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;
type Events = readonly ChatEvent[];
// Whether an entry can be undone, why it cannot, or when it was.
type UndoState =
  | { readonly state: "open" }
  | { readonly state: "refused"; readonly why: string }
  | { readonly state: "done"; readonly at: string };
// What a line of the log names: a record, a part, a plan, a to-do, or an open point.
interface LogRef {
  readonly kind: "record" | "part" | "plan" | "todo" | "point";
  readonly id: string;
  readonly title: string;
}
// What was there before or is there now: a thing, or a few words.
type Side = LogRef | string;
type LogAction =
  | "add"
  | "replace"
  | "change"
  | "move"
  | "reorder"
  | "postpone"
  | "drop"
  | "restore"
  | "remove"
  | "accept"
  | "decline"
  | "confirm"
  | "thread"
  | "tick"
  | "stop"
  | "undo"
  | "turn";
// What a call did: the kind of action, its words, the thing it was done to, and what that was
// before and is now.
interface Line {
  readonly action: LogAction;
  readonly verb: string;
  readonly about?: LogRef;
  // The words after the thing, where the line has some.
  readonly tail?: string;
  readonly before?: Side;
  readonly now?: Side;
  // Whether before and now are two wordings of one text, to be shown by their difference.
  readonly reworded?: boolean;
}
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
];
const NOT_LOGGED: readonly Call["tool"][] = ["respond", "reopen"];
const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const STATES = { on: "On the list", later: "Later", dropped: "Dropped", proposed: "Proposed" };
const NO_PART = "No part";
const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens > 10 && tens < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};

interface PartNow {
  name: string;
  text: string;
  mock: boolean;
  state: keyof typeof STATES;
}
// What each call did, as a line of the log.
function lines(events: Events) {
  const parts = new Map<string, PartNow>();
  let order: string[] = [];
  const titles = new Map<string, string>();
  const points = new Map<string, string>();
  const todos = new Map<string, string>();
  const placed = new Map<string, string>();
  const proposals = new Map<string, Extract<Call, { tool: "propose" }>>();
  const made = new Map<string, Line>();
  const part = (id: string): LogRef => ({ kind: "part", id, title: parts.get(id)?.name ?? "" });
  const record = (id: string): LogRef => ({ kind: "record", id, title: titles.get(id) ?? "" });
  const todo = (id: string): LogRef => ({ kind: "todo", id, title: todos.get(id) ?? "" });
  const item = (id: string): LogRef =>
    titles.has(id) ? record(id) : { kind: "point", id, title: points.get(id) ?? "" };
  const place = (id: string) => `${ordinal(order.indexOf(id) + 1)} of ${order.length}`;
  const line = (call: Call): Line | null => {
    switch (call.tool) {
      case "part":
        parts.set(call.id, {
          name: call.name,
          text: call.text,
          mock: call.mock === true,
          state: call.by === "person" ? "on" : "proposed",
        });
        order.push(call.id);
        for (const each of [...(call.records ?? []), ...(call.points ?? [])])
          placed.set(each, call.id);
        return { action: "add", verb: "Added", about: part(call.id) };
      case "parts-withdraw": {
        const [only] = call.parts;
        const said: Line =
          call.parts.length === 1 && only
            ? { action: "remove", verb: "Removed", about: part(only) }
            : { action: "remove", verb: `Removed ${plural(call.parts.length, "part")}` };
        order = order.filter((id) => !call.parts.includes(id));
        return said;
      }
      case "part-edit": {
        const was = parts.get(call.part);
        if (!was) return null;
        const is = {
          ...was,
          name: call.name ?? was.name,
          text: call.text ?? was.text,
          mock: call.mock ?? was.mock,
        };
        parts.set(call.part, is);
        const about = part(call.part);
        const changed = (["name", "text", "mock"] as const).filter(
          (each) => was[each] !== is[each],
        );
        const [only] = changed;
        const change = { action: "change", about } as const;
        if (changed.length !== 1) return { ...change, verb: "Changed several details of" };
        if (only === "name") return { ...change, verb: "Renamed", before: was.name };
        if (only === "text")
          return {
            ...change,
            verb: "Changed the description of",
            before: was.text,
            now: is.text,
            reworded: true,
          };
        const screen = (has: boolean) => (has ? "Has a screen" : "No screen");
        return {
          ...change,
          verb: "Changed the screen setting of",
          before: screen(was.mock),
          now: screen(is.mock),
        };
      }
      case "place": {
        const [first] = call.items;
        const from = placed.get(first ?? "");
        const records = call.items.filter((each) => titles.has(each)).length;
        for (const each of call.items)
          if (call.part === null) placed.delete(each);
          else placed.set(each, call.part);
        const now = call.part === null ? NO_PART : part(call.part);
        if (call.items.length === 1 && first)
          return {
            action: "move",
            verb: "Moved",
            about: item(first),
            tail: "to another part",
            before: from === undefined ? NO_PART : part(from),
            now,
          };
        const what = [
          records > 0 && plural(records, "record"),
          call.items.length > records && plural(call.items.length - records, "open point"),
        ]
          .filter(Boolean)
          .join(" and ");
        return { action: "move", verb: `Moved ${what} to another part`, now };
      }
      case "part-move": {
        const before = place(call.part);
        order = order.filter((id) => id !== call.part);
        const at = call.before === null ? -1 : order.indexOf(call.before);
        order.splice(at < 0 ? order.length : at, 0, call.part);
        return {
          action: "reorder",
          verb: "Reordered",
          about: part(call.part),
          before,
          now: place(call.part),
        };
      }
      case "part-set": {
        const was = parts.get(call.part);
        if (!was) return null;
        parts.set(call.part, { ...was, state: call.state });
        const how = {
          on: { action: "restore", verb: "Put", tail: "back on the list" },
          later: { action: "postpone", verb: "Moved", tail: "to later" },
          dropped: { action: "drop", verb: "Dropped" },
        } as const;
        return {
          ...how[call.state],
          about: part(call.part),
          before: STATES[was.state],
          now: STATES[call.state],
        };
      }
      case "part-plan":
        return {
          action: "add",
          verb: "Created the plan",
          about: { kind: "plan", id: call.task, title: parts.get(call.part)?.name ?? "" },
        };
      case "todo":
        todos.set(call.id, call.text);
        return { action: "add", verb: "Added", about: todo(call.id) };
      case "todo-done":
        return { action: "tick", verb: call.done ? "Ticked" : "Unticked", about: todo(call.todo) };
      case "open-point":
        points.set(call.id, call.text);
        if (call.part) placed.set(call.id, call.part);
        return null;
      case "add": {
        titles.set(call.record, call.title);
        const into = call.part ?? (call.replaces && placed.get(call.replaces));
        if (into) placed.set(call.record, into);
        return call.replaces
          ? {
              action: "replace",
              verb: "Replaced a record with",
              about: record(call.record),
              before: record(call.replaces),
            }
          : { action: "add", verb: "Recorded", about: record(call.record) };
      }
      case "propose":
        proposals.set(call.id, call);
        return null;
      case "reopen":
        for (const id of call.parts) {
          const was = parts.get(id);
          if (was) parts.set(id, { ...was, state: "proposed" });
        }
        return null;
      case "answer": {
        const proposal = proposals.get(call.proposal);
        if (!proposal) return null;
        const action = call.accept ? "accept" : "decline";
        if (proposal.operation === "roadmap") {
          if (call.accept)
            for (const [id, each] of parts)
              if (each.state === "proposed") parts.set(id, { ...each, state: "on" });
          return { action, verb: call.accept ? "Accepted the roadmap" : "Declined the roadmap" };
        }
        if (proposal.operation === "project-rename")
          return call.accept
            ? {
                action: "change",
                verb: "Renamed the project",
                ...(call.before !== undefined ? { before: call.before } : {}),
                now: proposal.value,
              }
            : { action, verb: `Declined the name “${proposal.value}”` };
        return call.accept && call.made
          ? {
              action: "add",
              verb: "Created the plan",
              about: { kind: "plan", id: call.made, title: proposal.value },
            }
          : { action, verb: `Declined the plan “${proposal.value}”` };
      }
      case "confirm":
        return { action: "confirm", verb: "Confirmed", about: record(call.record) };
      case "ask":
        return { action: "thread", verb: "Opened a thread on", about: record(call.ref) };
      case "reply":
        return { action: "thread", verb: "Replied in a thread on", about: record(call.ref) };
      case "close":
        return { action: "thread", verb: "Resolved a thread on", about: record(call.ref) };
      case "stop":
        return { action: "stop", verb: "Stopped the session’s reply" };
      case "undo": {
        const undone = made.get(call.of);
        return {
          action: "undo",
          verb: `Undid: ${(undone?.verb ?? "").replace(/^./u, (first) => first.toLowerCase())}`,
          ...(undone?.about ? { about: undone.about } : {}),
          ...(undone?.tail ? { tail: undone.tail } : {}),
        };
      }
      default:
        return null;
    }
  };
  for (const event of events) {
    const said = event.kind === "call" ? line(event) : null;
    if (said) made.set(event.id, said);
  }
  return made;
}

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
  const text = said.length > 0 ? said.join(" · ") : `made ${plural(changes.length, "change")}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// A project's log: everything done to it, in the order it was done. What a session changed in one turn is
// one entry that holds its single changes. What an undo wrote is part of the undo's entry. A
// project the prototype cannot write to offers no undo.
export function historyOf(events: Events, writable: boolean): readonly LogEntry[] {
  const made = lines(events);
  const { of, written } = undos(events);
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
    if (event.by === "person" && (event.kind === "message" || event.tool === "respond")) endTurn();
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
