import type { Need } from "../../shared/planCalls.ts";
import type { Followed } from "../preferences/types.ts";
import type { Seeder } from "../seed/agent.ts";
import { area, decision, entry } from "../seed/drafts.ts";
import type { ChatLog } from "./log.ts";
import type { EntryNote } from "./noting.ts";
import type { Finding, Proposable } from "./types.ts";

// The role the session writes records and thread messages as.
const ROLE = "coordinator";

export interface Note {
  readonly area: readonly [name: string, title: string, intro: string];
  readonly title: string;
  readonly text: string;
  readonly why: string;
  // What she typed that the record rests on, which lodge keeps as her words.
  readonly quote?: string;
  // Whether the record rests on an answer or a message of hers; without it the session concluded
  // it. `words` is what her confirmation carries, and `account` the session's own sentence on the
  // offered choices she took.
  readonly said?: boolean;
  readonly words?: string;
  readonly account?: string;
  // The entries of a decision about things that stand side by side; without them the record
  // has one entry, with the record's title and text.
  readonly entries?: readonly EntryNote[];
  // The earlier record this one replaces, with its entries.
  readonly replaces?: { readonly record: string; readonly entries: readonly string[] };
  // What the record takes over from an earlier one that stays in force, and the entry it is.
  readonly extends?: { readonly key: string; readonly entry: string };
  // The further entries the record folds into the one it extends, which are retired.
  readonly merges?: readonly { readonly key: string; readonly entry: string }[];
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
  readonly needs?: readonly Need[];
  // The roadmap it is a stage of; the features where it is empty.
  readonly roadmap?: string;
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
  readonly about?: string | undefined;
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
        ...(how.about !== undefined ? { about: how.about } : {}),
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
        ...(n.needs?.length ? { needs: n.needs } : {}),
        ...(n.roadmap ? { roadmap: n.roadmap } : {}),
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
    editPart: (
      part: string,
      how: { name?: string; text?: string; mock?: boolean; needs?: readonly Need[] },
    ) => log.put({ ...call, tool: "part-edit", part, ...how }),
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
    // Her words a record of the project rests on; undefined where it has none.
    async quoteOf(record: string): Promise<string | undefined> {
      const shown = await s.agent("show", { ref: record, reasoning: false, provenance: true });
      return (shown["level3"] as { quote?: { text?: string } | null } | null)?.quote?.text;
    },
    // Adds a decision with the entries it creates. Where it replaces an earlier record it edits
    // the entries it corrects and retires the ones it leaves out; where it extends an entry it
    // edits that one and retires the entries it folds in, and the earlier record stays in force. Confirms it with her words where it
    // has them.
    async add(n: Note) {
      const [name, title, intro] = n.area;
      const old = n.replaces?.entries ?? [
        ...(n.extends ? [n.extends.entry] : []),
        ...(n.merges ?? []).map((each) => each.entry),
      ];
      const given = n.entries ?? [
        { ...(old[0] !== undefined ? { id: old[0] } : {}), title: n.title, text: n.text },
      ];
      const entries = await Promise.all(
        given.map(async (each) => ({
          ...each,
          id: each.id ?? (await s.mint()),
          base: each.id === undefined ? undefined : await s.base(each.id),
        })),
      );
      const created = entries.filter((each) => each.base === undefined).map((each) => each.id);
      const kept = new Set(entries.map((each) => each.id));
      const first = !log.events.some(
        (event) => event.kind === "call" && event.tool === "add" && event.area === title,
      );
      const when = new Date(log.now()).toLocaleString("sv").slice(0, 16);
      const record = await s.add(
        decision(
          {
            title: n.title,
            by: ROLE,
            changes: [
              ...entries.map(({ id, base }) => ({
                entry: id,
                action: base === undefined ? "create" : "edit",
              })),
              ...old.filter((id) => !kept.has(id)).map((entry) => ({ entry, action: "retire" })),
            ],
            ...(n.replaces ? { replaces: [n.replaces.record] } : {}),
            ...(n.quote ? { quote: { text: n.quote, where: "project chat", when } } : {}),
          },
          n.text,
          n.account ? `${n.why} ${n.account}` : n.why,
        ),
        ...entries.map((each) =>
          entry(each.id, name, each.title, each.text, each.base ? { base: each.base } : {}),
        ),
        ...(first && created.length > 0 ? [area(name, title, intro, created)] : []),
      );
      if (n.said && n.words && !hold) await s.confirm(record, n.words);
      const [only] = entries;
      log.put({
        ...call,
        tool: "add",
        record,
        entry: only?.id ?? "",
        ...(n.replaces ? { replaces: n.replaces.record } : {}),
        ...(n.extends ? { extends: n.extends.key } : {}),
        ...(n.merges?.length ? { merges: n.merges.map((each) => each.key) } : {}),
        ...(entries.length === 1 ? { text: only?.text ?? n.text } : {}),
        ...(n.settles?.length ? { settles: n.settles } : {}),
        ...(n.part !== undefined && entries.length === 1 ? { part: n.part } : {}),
        title: n.title,
        ...(entries.length > 1
          ? {
              entries: entries.map(({ id, title: named, text, part }) => ({
                id,
                title: named,
                text,
                ...(part !== undefined ? { part } : {}),
              })),
            }
          : {}),
        area: title,
        basis: n.said ? "said" : "inferred",
        ...(n.follows ? { follows: n.follows } : {}),
      });
      return { record, entries: entries.length > 1 ? entries.map((each) => each.id) : [] };
    },
    async reply(ref: string, thread: string, text: string) {
      await s.agent("reply", { thread, by: ROLE, text });
      log.put({ ...call, tool: "reply", ref, thread, text });
    },
  };
}
