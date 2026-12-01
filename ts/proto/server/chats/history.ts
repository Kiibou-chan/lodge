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
export interface LogEntry {
  readonly id: string;
  readonly at: string;
  readonly by: "person" | "session";
  readonly text: string;
  // The record or the task the entry is about.
  readonly record?: string;
  readonly task?: string;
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

// What each call did, as a line of the log, with the record or task it is about.
function lines(events: Events) {
  const parts = new Map<string, { name: string; text: string; mock: boolean }>();
  const titles = new Map<string, string>();
  const points = new Map<string, string>();
  const todos = new Map<string, string>();
  const proposals = new Map<string, Extract<Call, { tool: "propose" }>>();
  const made = new Map<string, Pick<LogEntry, "text" | "record" | "task">>();
  const part = (id: string | null) => `“${parts.get(id ?? "")?.name ?? ""}”`;
  const title = (record: string) => `“${titles.get(record) ?? ""}”`;
  const line = (call: Call): Pick<LogEntry, "text" | "record" | "task"> | null => {
    switch (call.tool) {
      case "part":
        parts.set(call.id, { name: call.name, text: call.text, mock: call.mock === true });
        return { text: `Added part ${part(call.id)}` };
      case "parts-withdraw":
        return {
          text:
            call.parts.length === 1
              ? `Removed part ${part(call.parts[0] ?? "")}`
              : `Removed ${plural(call.parts.length, "part")}`,
        };
      case "part-edit": {
        const was = parts.get(call.part);
        if (!was) return null;
        const is = {
          name: call.name ?? was.name,
          text: call.text ?? was.text,
          mock: call.mock ?? was.mock,
        };
        parts.set(call.part, is);
        const changed = (["name", "text", "mock"] as const).filter(
          (each) => was[each] !== is[each],
        );
        const [only] = changed;
        if (changed.length !== 1) return { text: `Changed several details of part “${is.name}”` };
        if (only === "name") return { text: `Renamed part “${was.name}” to “${is.name}”` };
        if (only === "text") return { text: `Changed the description of part “${is.name}”` };
        return { text: `Marked part “${is.name}” as having ${is.mock ? "a" : "no"} screen` };
      }
      case "place": {
        const [first] = call.items;
        const records = call.items.filter((item) => titles.has(item)).length;
        const what =
          call.items.length === 1
            ? `“${titles.get(first ?? "") ?? points.get(first ?? "") ?? ""}”`
            : [
                records > 0 && plural(records, "record"),
                call.items.length > records && plural(call.items.length - records, "open point"),
              ]
                .filter(Boolean)
                .join(" and ");
        return {
          text:
            call.part === null
              ? `Removed ${what} from ${call.items.length === 1 ? "its part" : "their parts"}`
              : `Moved ${what} to part ${part(call.part)}`,
        };
      }
      case "part-move":
        return {
          text:
            call.before === null
              ? `Moved part ${part(call.part)} to the end`
              : `Moved part ${part(call.part)} before ${part(call.before)}`,
        };
      case "part-set":
        return {
          text: {
            on: `Put part ${part(call.part)} back on the list`,
            later: `Moved part ${part(call.part)} to later`,
            dropped: `Dropped part ${part(call.part)}`,
          }[call.state],
        };
      case "part-plan":
        return { text: `Created the plan for part ${part(call.part)}`, task: call.task };
      case "todo":
        todos.set(call.id, call.text);
        return { text: `Added to-do “${call.text}”` };
      case "todo-done":
        return {
          text: `${call.done ? "Ticked" : "Unticked"} to-do “${todos.get(call.todo) ?? ""}”`,
        };
      case "open-point":
        points.set(call.id, call.text);
        return null;
      case "add": {
        titles.set(call.record, call.title);
        const text = call.replaces
          ? `Recorded ${title(call.record)} in place of ${title(call.replaces)}`
          : `Recorded ${title(call.record)}`;
        return { text, record: call.record };
      }
      case "propose":
        proposals.set(call.id, call);
        return null;
      case "answer": {
        const proposal = proposals.get(call.proposal);
        if (!proposal) return null;
        const verb = call.accept ? "Accepted" : "Declined";
        if (proposal.operation === "roadmap") return { text: `${verb} the roadmap` };
        if (proposal.operation === "project-rename")
          return {
            text: call.accept
              ? `Renamed the project to “${proposal.value}”`
              : `Declined the name “${proposal.value}”`,
          };
        return {
          text: call.accept
            ? `Created the plan “${proposal.value}”`
            : `Declined the plan “${proposal.value}”`,
          ...(call.made ? { task: call.made } : {}),
        };
      }
      case "confirm":
        return { text: `Confirmed ${title(call.record)}`, record: call.record };
      case "ask":
        return { text: `Opened a thread on ${title(call.ref)}`, record: call.ref };
      case "reply":
        return { text: `Replied in a thread on ${title(call.ref)}`, record: call.ref };
      case "close":
        return { text: `Resolved a thread on ${title(call.ref)}`, record: call.ref };
      case "stop":
        return { text: "Stopped the session’s reply" };
      case "undo":
        return { text: `Undid: ${made.get(call.of)?.text ?? ""}` };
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

// A project's log: everything done to it, newest first. What a session changed in one turn is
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
              text: `Made ${turn.length} changes`,
              changes: turn.toReversed(),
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
    const entry = { id: event.id, at: event.at, by: event.by, ...said, ...undoOf(event) };
    if (event.by === "session") turn.push(entry);
    else entries.push(entry);
  }
  endTurn();
  return entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => Date.parse(b.entry.at) - Date.parse(a.entry.at) || b.index - a.index)
    .map(({ entry }) => entry);
}
