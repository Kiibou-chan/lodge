import { FEATURES } from "../../shared/roadmapCalls.ts";
import { roadmapOf } from "./standing.ts";
import type { ChatEvent, Verdict } from "./types.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;
// What a line of the log names: a record, a part, a plan, a to-do, or an open point.
export interface LogRef {
  readonly kind: "record" | "part" | "plan" | "todo" | "point";
  readonly id: string;
  readonly title: string;
}
// What was there before or is there now: a thing, or a few words.
type Side = LogRef | string;
export type LogAction =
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
  | "check"
  | "turn";
// What a call did: the kind of action, its words, the thing it was done to, and what that was
// before and is now.
export interface Line {
  readonly action: LogAction;
  readonly verb: string;
  readonly about?: LogRef;
  // The words after the thing, where the line has some.
  readonly tail?: string;
  readonly before?: Side;
  readonly now?: Side;
  // Whether before and now are two wordings of one text, to be shown by their difference.
  readonly reworded?: boolean;
  // The runs of a roadmap's check that the line stands for, in order.
  readonly runs?: readonly Verdict[];
}
export const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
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
  roadmap: string;
}
// What each call did, as a line of the log.
export function lines(events: readonly ChatEvent[]) {
  const parts = new Map<string, PartNow>();
  let order: string[] = [];
  const titles = new Map<string, string>();
  const points = new Map<string, string>();
  const todos = new Map<string, string>();
  const placed = new Map<string, string>();
  const proposals = new Map<string, Extract<Call, { tool: "propose" }>>();
  const made = new Map<string, Line>();
  // The roadmap check runs since the last proposal, with the line that stands for them.
  let runs: Verdict[] = [];
  const found = (verdict: Verdict) =>
    verdict.outcome === "clean"
      ? "· nothing found"
      : `· ${plural(verdict.findings.length, "finding")}`;
  const checked = (about: LogRef, verdict: Verdict): Line =>
    verdict.outcome === "failed"
      ? { action: "check", verb: "Check of", about, tail: "failed" }
      : { action: "check", verb: "Checked", about, tail: found(verdict) };
  const part = (id: string): LogRef => ({ kind: "part", id, title: parts.get(id)?.name ?? "" });
  // The steps of the plans by name, and the task her go made for each.
  const steps = new Map<string, string>();
  const stepTasks = new Map<string, string>();
  const step = (id: string): LogRef => ({
    kind: "plan",
    id: stepTasks.get(id) ?? "",
    title: steps.get(id) ?? "",
  });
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
          roadmap: roadmapOf(call),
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
        // Parts a session named and took back before the person saw them leave no line.
        if (call.by === "session") {
          for (const id of call.parts) made.delete(id);
          return null;
        }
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
          verb: "Started the plan",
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
        for (const each of call.entries ?? []) titles.set(each.id, each.title);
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
        if (call.operation === "roadmap") runs = [];
        return null;
      case "check": {
        const { outcome, findings } = call;
        const verdict = { outcome, findings };
        if (call.of === "record" || call.of === "assumed")
          return checked(record(call.about), verdict);
        if (call.of === "point") return checked(item(call.about), verdict);
        if (call.of === "reply")
          return {
            action: "check",
            verb: `Left ${plural(findings.length, "question")} of yours without an answer`,
          };
        // The runs before a proposal are one line, at the first of them.
        if (call.about !== "")
          return { action: "check", verb: "Checked the roadmap again", runs: [verdict] };
        runs.push(verdict);
        return runs.length === 1 ? { action: "check", verb: "Checked the roadmap", runs } : null;
      }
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
          // The go is for the proposed parts of the roadmap the proposal is of.
          const roadmap = proposal.value ?? FEATURES;
          if (call.accept)
            for (const [id, each] of parts)
              if (each.state === "proposed" && each.roadmap === roadmap)
                parts.set(id, { ...each, state: "on" });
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
        if (proposal.operation === "contract" || proposal.operation === "shape") {
          const what = proposal.operation === "contract" ? "contract" : "shape of the code";
          return {
            action,
            verb: `${call.accept ? "Accepted" : "Declined"} the ${what} of “${parts.get(proposal.value)?.name ?? steps.get(proposal.value) ?? ""}”`,
          };
        }
        if (proposal.operation === "plan") {
          for (const [id, task] of Object.entries(call.tasks ?? {})) stepTasks.set(id, task);
          return {
            action,
            verb: call.accept ? "Accepted the plan" : "Declined the plan",
            about: {
              kind: "plan",
              id: call.made ?? "",
              title: parts.get(proposal.value)?.name ?? "",
            },
          };
        }
        return call.accept && call.made
          ? {
              action: "add",
              verb: "Created the plan",
              about: { kind: "plan", id: call.made, title: proposal.value },
            }
          : { action, verb: `Declined the plan “${proposal.value}”` };
      }
      case "step":
        steps.set(call.id, call.name);
        return null;
      case "step-edit":
        if (call.name !== undefined) steps.set(call.step, call.name);
        return null;
      case "built":
        return call.outcome === "built"
          ? { action: "add", verb: "Built the step", about: step(call.step) }
          : {
              action: "stop",
              verb: call.outcome === "asks" ? "The builder asks about" : "The builder stopped at",
              about: step(call.step),
            };
      case "build-back":
        return { action: "change", verb: "Sent back the step", about: step(call.step) };
      case "build-stop":
        return { action: "stop", verb: "Stopped the builder of", about: step(call.step) };
      case "step-ok":
        return { action: "confirm", verb: "Accepted the step", about: step(call.step) };
      case "confirm":
        return { action: "confirm", verb: "Confirmed", about: record(call.record) };
      case "go-confirm":
        return { action: "confirm", verb: "Confirmed the session's go" };
      case "ask":
        return { action: "thread", verb: "Opened a thread on", about: record(call.ref) };
      case "reply":
        return { action: "thread", verb: "Replied in a thread on", about: record(call.ref) };
      case "close":
        return { action: "thread", verb: "Resolved a thread on", about: record(call.ref) };
      case "rename":
        return {
          action: "change",
          verb: "Renamed the project",
          before: call.before,
          now: call.name,
        };
      case "ask-instead":
        return {
          action: "remove",
          verb: "Took back, to be asked instead:",
          about: record(call.record),
        };
      case "point-now":
        return {
          action: "restore",
          verb: `Asked the open point “${points.get(call.point) ?? ""}” now`,
        };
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
