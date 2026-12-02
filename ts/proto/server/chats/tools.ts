import type { Followed } from "../preferences/types.ts";
import type { Seeder } from "../seed/agent.ts";
import { area, decision, entry } from "../seed/drafts.ts";
import type { ChatLog } from "./log.ts";
import type { Finding, Proposable } from "./types.ts";

// The role the session writes records and thread messages as.
const ROLE = "coordinator";

export interface Note {
  readonly area: readonly [name: string, title: string, intro: string];
  readonly title: string;
  readonly text: string;
  readonly why: string;
  // Her words the record rests on; without them the session concluded it.
  readonly quote?: string;
  // The earlier record this one replaces, with the entry it edits.
  readonly replaces?: { readonly record: string; readonly entry: string };
  // The open points the record settles.
  readonly settles?: readonly string[];
  // The part of the project the record belongs to.
  readonly part?: string;
  // The working preference the session says it followed in writing it.
  readonly follows?: Followed | undefined;
}
// A part as the session names it, with the earlier records and points it takes in.
export interface PartNote {
  readonly name: string;
  readonly text: string;
  readonly mock?: boolean;
  readonly records?: readonly string[];
  readonly points?: readonly string[];
  // Records that stay in their own part and belong to this one as well.
  readonly shared?: readonly string[];
}
// How an open point is put: the answers the session sees, the one it would take and why, and
// whether it waits for its part's plan.
export interface PointNote {
  readonly choices?: readonly string[];
  readonly recommended?: string | undefined;
  readonly why?: string | undefined;
  // What taking each choice means for the project, in the order of the choices.
  readonly means?: readonly string[];
  readonly several?: boolean;
  readonly part?: string | undefined;
  readonly later?: boolean;
  readonly follows?: Followed | undefined;
}

// What a session can do in a project's chat, each as one call that the chat's log keeps. `add`
// and `reply` are operations of the server; the others are tools it would have to grow.
// `hold` leaves a record in the person's words unconfirmed, for a check to confirm it.
export function sessionTools(s: Seeder, log: ChatLog, hold = false) {
  const call = { kind: "call", by: "session" } as const;
  return {
    say: (text: string, follows?: Followed) =>
      log.put({ kind: "message", by: "session", text, ...(follows ? { follows } : {}) }),
    toAsk: (matters: readonly string[], raised: readonly string[]) =>
      log.put({ ...call, tool: "to-ask", matters, raised }),
    heading: (title: string) => log.put({ ...call, tool: "heading", title }),
    openPoint: (text: string, how: PointNote = {}) =>
      log.put({
        ...call,
        tool: "open-point",
        text,
        ...(how.choices?.length ? { choices: how.choices } : {}),
        ...(how.recommended !== undefined ? { recommended: how.recommended } : {}),
        ...(how.why !== undefined ? { why: how.why } : {}),
        ...(how.means?.length ? { means: how.means } : {}),
        ...(how.several ? { several: true } : {}),
        ...(how.part !== undefined ? { part: how.part } : {}),
        ...(how.later ? { later: true } : {}),
        ...(how.follows ? { follows: how.follows } : {}),
      }),
    part: (n: PartNote) =>
      log.put({
        ...call,
        tool: "part",
        name: n.name,
        text: n.text,
        ...(n.mock ? { mock: true } : {}),
        ...(n.records?.length ? { records: n.records } : {}),
        ...(n.points?.length ? { points: n.points } : {}),
        ...(n.shared?.length ? { shared: n.shared } : {}),
      }),
    todo: (text: string, part?: string) =>
      log.put({ ...call, tool: "todo", text, ...(part !== undefined ? { part } : {}) }),
    suggestName: (name: string, text?: string) =>
      log.put({ ...call, tool: "name-suggest", name, ...(text ? { text } : {}) }),
    suggestPreference: (text: string) => log.put({ ...call, tool: "preference-suggest", text }),
    retract: (proposal: string) => log.put({ ...call, tool: "retract", proposal }),
    discuss: (point: string) => log.put({ ...call, tool: "discuss", point }),
    settlePoint: (point: string, reason: string) =>
      log.put({ ...call, tool: "settle-point", point, reason }),
    editPart: (part: string, how: { name?: string; text?: string; mock?: boolean }) =>
      log.put({ ...call, tool: "part-edit", part, ...how }),
    movePart: (part: string, before: string | null) =>
      log.put({ ...call, tool: "part-move", part, before }),
    place: (items: readonly string[], part: string | null) =>
      log.put({ ...call, tool: "place", items, part }),
    share: (record: string, part: string) => log.put({ ...call, tool: "share", record, part }),
    withdrawParts: (parts: readonly string[]) =>
      log.put({ ...call, tool: "parts-withdraw", parts }),
    propose: (
      operation: Proposable,
      title: string,
      text: string,
      value: string,
      findings: readonly Finding[] = [],
    ) =>
      log.put({
        ...call,
        tool: "propose",
        operation,
        title,
        text,
        value,
        ...(findings.length > 0 ? { findings } : {}),
      }),
    // Adds a decision with the entry it creates, or with the entry it edits where it replaces an
    // earlier record, and confirms it with her words where it has them.
    async add(n: Note) {
      const [name, title, intro] = n.area;
      const id = n.replaces?.entry ?? (await s.mint());
      const first = !log.events.some(
        (event) => event.kind === "call" && event.tool === "add" && event.area === title,
      );
      const when = new Date(log.now()).toLocaleString("sv").slice(0, 16);
      const record = await s.add(
        decision(
          {
            title: n.title,
            by: ROLE,
            changes: [{ entry: id, action: n.replaces ? "edit" : "create" }],
            ...(n.replaces ? { replaces: [n.replaces.record] } : {}),
            ...(n.quote ? { quote: { text: n.quote, where: "project chat", when } } : {}),
          },
          n.text,
          n.why,
        ),
        entry(id, name, n.title, n.text, n.replaces ? { base: await s.base(id) } : {}),
        ...(first && !n.replaces ? [area(name, title, intro, [id])] : []),
      );
      if (n.quote && !hold) await s.confirm(record, n.quote);
      log.put({
        ...call,
        tool: "add",
        record,
        entry: id,
        ...(n.replaces ? { replaces: n.replaces.record } : {}),
        ...(n.settles?.length ? { settles: n.settles } : {}),
        ...(n.part !== undefined ? { part: n.part } : {}),
        title: n.title,
        area: title,
        basis: n.quote ? "said" : "inferred",
        ...(n.follows ? { follows: n.follows } : {}),
      });
      return record;
    },
    async reply(ref: string, thread: string, text: string) {
      await s.agent("reply", { thread, by: ROLE, text });
      log.put({ ...call, tool: "reply", ref, thread, text });
    },
  };
}
