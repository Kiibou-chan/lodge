// The talk before one task of a plan, as the chat's list gives it: its areas, what it settled,
// what it asks the author, what it set aside, and the exchanges between the framing session and
// the seat. The server and the page both read it from here.
import { askedBook, type Reply } from "./askedBook.ts";
import { isCall, type Listed } from "./planCalls.ts";
import { visible } from "./takeback.ts";
import type { AskedIn, LaterTask, TalkArea, TalkTask, TalkWay } from "./talkCalls.ts";

const TALK_TOOLS = [
  "talk-areas",
  "talk-settle",
  "talk-ask",
  "talk-later",
  "talk-withdraw",
  "talk-say",
  "talk-answer",
  "talk-check",
  "talk-missed",
  "talk-done",
] as const;

export interface Settled {
  readonly id: string;
  readonly key: string;
  readonly area: string;
  readonly thing: string;
  readonly text: string;
  readonly source: string;
  readonly assumption: boolean;
  readonly insteadOf: string;
  // The open question for the author it assumes an answer to, by its key.
  readonly assumes: string | null;
}
export interface Asked {
  readonly id: string;
  readonly key: string;
  readonly area: string;
  readonly text: string;
  readonly would: string;
  readonly ways?: readonly TalkWay[];
  // The index of the way that holds until she answers.
  readonly assumed?: number;
  // What she answered; null until she does.
  reply: Reply | null;
  // Whether a settled thing says her answer settled it.
  answered: boolean;
  withdrawn: boolean;
}
export type { Reply };
export interface Later {
  readonly id: string;
  readonly for: LaterTask;
  readonly thing: string;
}
// One thing the framing session laid out and asked, with the answer and who gave it.
export interface Exchange {
  readonly id: string;
  readonly at: string;
  readonly say: string;
  readonly answer: string | null;
  readonly by: "seat" | "author" | null;
  readonly findings: readonly string[];
}
export interface Talk<T extends AskedIn = TalkTask> {
  readonly of: string;
  readonly task: T;
  readonly started: boolean;
  readonly done: boolean;
  readonly left: readonly string[];
  readonly areas: readonly TalkArea[];
  readonly settled: readonly Settled[];
  // What the talks of the part's earlier rounds settled and this round has not taken up again,
  // which stands as given.
  readonly before: readonly Settled[];
  readonly asked: readonly Asked[];
  readonly later: readonly Later[];
  readonly exchanges: readonly Exchange[];
  // What each read of the talk found that it had not asked, as it was about to end.
  readonly missed: readonly (readonly string[])[];
  // The matters the framing session still means to ask, as its last turn listed them.
  readonly toAsk: readonly string[];
  // The exchange that waits for an answer.
  readonly open: Exchange | null;
}
type Message = Listed & {
  readonly kind: "message";
  readonly text?: string;
  readonly thread?: string;
};

// Who answers in the talks of a plan: a session in the author's seat unless she chose herself.
export function seatOf(events: readonly Listed[], of: string): "agent" | "author" {
  let seat: "agent" | "author" = "agent";
  for (const event of visible(events))
    if (isCall(event, "talk-seat") && event.of === of) seat = event.to;
  return seat;
}

export function talkOf<T extends AskedIn = TalkTask>(
  events: readonly Listed[],
  of: string,
  task: T,
): Talk<T> {
  let areas: readonly TalkArea[] = [];
  const settled = new Map<string, Settled>();
  const asked = askedBook<Asked>();
  const later: Later[] = [];
  const exchanges: Exchange[] = [];
  let done = false;
  let left: readonly string[] = [];
  let toAsk: readonly string[] = [];
  const missed: (readonly string[])[] = [];
  let started = false;
  const before = new Map<string, Settled>();
  const last = () => exchanges.at(-1);
  const answer = (text: string, by: "seat" | "author") => {
    const open = last();
    if (open && open.answer === null)
      exchanges[exchanges.length - 1] = { ...open, answer: text, by };
  };
  for (const event of visible(events)) {
    const message = event as Message;
    // What the author writes in the plan's chat while something is asked is her answer to it.
    if (event.kind === "message" && event.by === "person" && message.thread === of && !done)
      answer(message.text ?? "", "author");
    // A part taken up again talks anew about what changes; what was settled stands as given.
    if (isCall(event, "part-again") && event.part === of) {
      for (const each of settled.values()) before.set(each.key, { ...each, assumes: null });
      areas = [];
      settled.clear();
      asked.clear();
      later.length = 0;
      exchanges.length = 0;
      missed.length = 0;
      toAsk = [];
      done = false;
      left = [];
      started = false;
    }
    const call = TALK_TOOLS.find((tool) => isCall(event, tool));
    if (call === undefined) continue;
    const own = event as Listed & { readonly of: string; readonly task: AskedIn };
    if (own.of !== of || own.task !== task) continue;
    started = true;
    if (isCall(event, "talk-areas")) areas = event.areas;
    else if (isCall(event, "talk-settle")) {
      before.delete(event.key);
      settled.set(event.key, {
        id: event.id,
        key: event.key,
        area: event.area,
        thing: event.thing,
        text: event.text,
        source: event.source,
        assumption: event.assumption === true,
        insteadOf: event.insteadOf ?? "",
        assumes: event.assumes ?? null,
      });
      if (event.answers !== undefined) asked.settle(event.answers);
    } else if (isCall(event, "talk-ask")) {
      asked.ask({
        id: event.id,
        key: event.key,
        area: event.area,
        text: event.text,
        would: event.would,
        ...(event.ways === undefined ? {} : { ways: event.ways }),
        ...(event.assumed === undefined ? {} : { assumed: event.assumed }),
        reply: null,
        answered: false,
        withdrawn: false,
      });
    } else if (isCall(event, "talk-later"))
      later.push({ id: event.id, for: event.for, thing: event.thing });
    else if (isCall(event, "talk-withdraw"))
      for (const key of event.keys) {
        settled.delete(key);
        asked.withdraw(key);
        before.delete(key);
      }
    else if (isCall(event, "talk-say")) {
      done = false;
      left = [];
      toAsk = event.toAsk;
      exchanges.push({
        id: event.id,
        at: event.at,
        say: event.text,
        answer: null,
        by: null,
        findings: [],
      });
    } else if (isCall(event, "talk-answer")) {
      if (event.by === "person" && event.key !== undefined)
        asked.reply(event.key, {
          text: event.text,
          ...(event.way === undefined ? {} : { way: event.way }),
        });
      else answer(event.text, "seat");
    } else if (isCall(event, "talk-check")) {
      const open = last();
      if (open) exchanges[exchanges.length - 1] = { ...open, findings: event.findings };
    } else if (isCall(event, "talk-missed")) missed.push(event.findings);
    else if (isCall(event, "talk-done")) {
      done = true;
      left = event.left ?? [];
    }
  }
  const open = last();
  return {
    of,
    task,
    started,
    done,
    left,
    areas,
    settled: [...settled.values()].map((each) => ({
      ...each,
      assumes:
        each.assumes !== null && asked.get(each.assumes)?.answered === false ? each.assumes : null,
    })),
    before: [...before.values()],
    asked: asked.list().map((each) => ({ ...each })),
    later,
    exchanges,
    missed,
    toAsk: done ? [] : toAsk,
    open: open && open.answer === null && !done ? open : null,
  };
}
