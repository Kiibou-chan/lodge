import type { Rows } from "../rows.ts";
import type { ChatEvent, Fresh } from "./types.ts";

// A turn of a real session: how far the chat was handed to it, and the conversation it left.
export interface TurnMark {
  readonly upTo: number;
  readonly conversation: string;
  // Which text of the instructions the turn ran under.
  readonly rules?: string;
}
// Something the person did beside the chat, as the server took it, under the event that notes it.
interface Beside {
  readonly event: string;
  readonly operation: string;
  readonly body: Readonly<Record<string, unknown>>;
}
// One of those that a rewind undid, with the event that noted it.
export type Undone = Beside & { readonly noted: ChatEvent };
// The project as it was just before one of the person's messages: its rows, and what it was
// called.
export interface Mark {
  readonly rows: Rows;
  readonly project: string;
  readonly label: string | null;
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
}

// One chat's list of events, in the order they happened, and what a rewind of it needs.
export function chatLog(project: string, kept?: KeptLog) {
  const events: ChatEvent[] = [...(kept?.events ?? [])];
  const seen = new Set(kept?.seen);
  const marks = new Map(
    Object.entries(kept?.marks ?? {}).map(([id, mark]) => [id, markOf(project, mark)]),
  );
  const turns: TurnMark[] = [...(kept?.turns ?? [])];
  const beside: Beside[] = [...(kept?.beside ?? [])];
  // The time the next events carry, while a seed replays a past chat.
  let past: string | null = null;
  const now = () => past ?? new Date().toISOString();
  return {
    project,
    events: events as readonly ChatEvent[],
    seen,
    // The project as it was just before each message or set of answers of the person.
    marks,
    turns,
    beside,
    now,
    backdate(at: string | null) {
      past = at;
    },
    put(event: Fresh): ChatEvent {
      const made = {
        ...event,
        id: `c-${String(events.length + 1).padStart(3, "0")}`,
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
      }
      turns.splice(0, turns.length, ...turns.filter((turn) => turn.upTo <= from));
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
    }),
  };
}
export type ChatLog = ReturnType<typeof chatLog>;
