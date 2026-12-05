import type { PlanStep } from "../../shared/planSteps.ts";
import { planningOf } from "../../shared/plans.ts";
import type { Rows } from "../rows.ts";
import type { ChatEvent, Fresh } from "./types.ts";

// A turn of a real session: how far the chat was handed to it, and the conversation it left.
export interface TurnMark {
  readonly upTo: number;
  readonly conversation: string;
  // Which text of the instructions the turn ran under.
  readonly rules?: string;
  // The step of the plan's planning the turn ran in; absent in a turn of before turns kept it,
  // and in the chats that have no steps.
  readonly step?: PlanStep;
}
// Something the person did beside the chat, as the server took it, under the event that notes it.
interface Beside {
  readonly event: string;
  readonly operation: string;
  readonly body: Readonly<Record<string, unknown>>;
}
// One of those that a rewind undid, with the event that noted it.
export type Undone = Beside & { readonly noted: ChatEvent };
type TaskLinks = Readonly<Record<string, Readonly<Record<string, string>>>>;

// The project as it was just before one of the person's messages: its rows, and what it was
// called.
export interface Mark {
  readonly rows: Rows;
  readonly project: string;
  readonly label: string | null;
  readonly approvalTasks?: TaskLinks;
}
// A mark kept before marks held the project's name is the rows alone.
const markOf = (project: string, kept: Mark | Rows): Mark =>
  "rows" in kept && "project" in kept
    ? (kept as Mark)
    : { rows: kept as Rows, project, label: null };
// A chat as it is kept between runs of the prototype.
export interface KeptLog {
  readonly events: readonly ChatEvent[];
  readonly seen: readonly string[];
  readonly marks: Readonly<Record<string, Mark | Rows>>;
  readonly turns: readonly TurnMark[];
  readonly beside: readonly Beside[];
  readonly approvalTasks?: TaskLinks;
  // The turns of each plan's own chat, by the part or subpart the plan is of.
  readonly threads?: Readonly<Record<string, readonly TurnMark[]>>;
}

function bindProposal<T extends Fresh>(events: readonly ChatEvent[], event: T): T {
  if (
    event.kind !== "call" ||
    event.tool !== "propose" ||
    event.revision !== undefined ||
    !["contract", "plan", "shape"].includes(event.operation)
  )
    return event;
  return { ...event, revision: planningOf(events).proposalRevision(event.operation, event.value) };
}

// One chat's list of events, in the order they happened, and what a rewind of it needs.
export function chatLog(project: string, kept?: KeptLog) {
  const events: ChatEvent[] = [];
  for (const event of kept?.events ?? []) events.push(bindProposal(events, event));
  const seen = new Set(kept?.seen);
  const marks = new Map(
    Object.entries(kept?.marks ?? {}).map(([id, mark]) => [id, markOf(project, mark)]),
  );
  const turns: TurnMark[] = [...(kept?.turns ?? [])];
  const approvalTasks = new Map(
    Object.entries(kept?.approvalTasks ?? {}).map(([id, tasks]) => [id, { ...tasks }]),
  );
  const taskLinks = (): TaskLinks =>
    Object.fromEntries([...approvalTasks].map(([proposal, tasks]) => [proposal, { ...tasks }]));
  const beside: Beside[] = [...(kept?.beside ?? [])];
  const threads = new Map(
    Object.entries(kept?.threads ?? {}).map(([of, marks]) => [of, [...marks]]),
  );
  // The time the next events carry, while a seed replays a past chat.
  let past: string | null = null;
  const now = () => past ?? new Date().toISOString();
  const nextId = () => `c-${String(events.length + 1).padStart(3, "0")}`;
  return {
    project,
    // What the turns of this chat are kept under, and the plan whose own chat it is; the
    // project's chat is of no plan.
    key: project,
    thread: null as string | null,
    threads,
    events: events as readonly ChatEvent[],
    seen,
    // The project as it was just before each message or set of answers of the person.
    marks,
    turns,
    beside,
    approvalTasks,
    taskLinks,
    now,
    backdate(at: string | null) {
      past = at;
    },
    nextId,
    put(event: Fresh): ChatEvent {
      const made = {
        ...bindProposal(events, event),
        id: nextId(),
        at: now(),
      } as ChatEvent;
      events.push(made);
      return made;
    },
    // Drops the events from `from` on with what hangs on them, and answers what the person did
    // beside the chat in that stretch.
    cut(from: number): readonly Undone[] {
      const dropped = events.splice(from);
      const gone = new Map(dropped.map((event) => [event.id, event]));
      for (const id of gone.keys()) {
        seen.delete(id);
        marks.delete(id);
        approvalTasks.delete(id);
      }
      for (const marks of [turns, ...threads.values()])
        marks.splice(0, marks.length, ...marks.filter((turn) => turn.upTo <= from));
      const undone = beside.flatMap((act) => {
        const noted = gone.get(act.event);
        return noted ? [{ ...act, noted }] : [];
      });
      beside.splice(0, beside.length, ...beside.filter((act) => !gone.has(act.event)));
      return undone;
    },
    kept: (): KeptLog => ({
      events,
      seen: [...seen],
      marks: Object.fromEntries(marks),
      turns,
      beside,
      threads: Object.fromEntries(threads),
      ...(approvalTasks.size > 0 ? { approvalTasks: taskLinks() } : {}),
    }),
  };
}
export type ChatLog = ReturnType<typeof chatLog>;

export const threadKey = (project: string, thread: string | null) =>
  thread === null ? project : `${project}#${thread}`;
// The chat of one plan in a project's chat: the same list of events, with turns of its own, and
// each event put through it is marked as the plan's. Null names the project's chat.
export function threadOf(log: ChatLog, thread: string | null): ChatLog {
  if (thread === log.thread) return log;
  if (thread === null) throw new Error("the project's chat is not reached from a plan's");
  const turns = log.threads.get(thread) ?? [];
  log.threads.set(thread, turns);
  return {
    ...log,
    key: threadKey(log.project, thread),
    thread,
    turns,
    put: (event) => log.put({ ...event, thread }),
  };
}
// Whether an event is in the chat of this plan; null asks for the project's chat.
export const inThread = (event: { readonly thread?: string }, thread: string | null) =>
  (event.thread ?? null) === thread;
