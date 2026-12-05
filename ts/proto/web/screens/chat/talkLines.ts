// The lines a plan's chat shows for the talk before a task: what the planning session laid out,
// what was answered, and what the talk settled, asked, set aside, and took back, each as it
// happened. Things of one kind that follow each other stand in one line.

import { askedBook, type Standing } from "../../../shared/askedBook.ts";
import { ranWords } from "../../../shared/sessions.ts";
import type { LaterTask, TalkArea, TalkTask, TalkWay } from "../../../shared/talkCalls.ts";
import type { ChatEvent } from "../../api/chat.ts";
import { firstSentence } from "./exchangeAbout.ts";

type Call = Extract<ChatEvent, { kind: "call" }>;

export interface SettledThing {
  readonly key: string;
  readonly thing: string;
  readonly text: string;
  readonly source: string;
  readonly assumption: boolean;
  // Whether it stands in place of a thing of the same key from earlier in the talk.
  readonly again: boolean;
}
// A question as the chat reads it; its standing is filled in as the chat is read.
export interface AskedThing extends Standing {
  // The call that asked it.
  readonly id: string;
  readonly text: string;
  readonly would: string;
  readonly again: boolean;
  readonly ways?: readonly TalkWay[];
  readonly assumed?: number;
}
export interface LaterThing {
  readonly id: string;
  readonly for: LaterTask;
  readonly thing: string;
}
// The lists are filled while the chat is read: a line takes what follows it of its own kind.
type TalkWhat =
  // `again` says the talk was started before and goes on after an end.
  | { readonly what: "start"; readonly task: TalkTask; readonly again: boolean }
  | { readonly what: "areas"; readonly areas: readonly TalkArea[] }
  // `ran` says with which model and effort the turn ran, once the turn has ended.
  // `exchange` counts the messages of the planning session in the talk from one; `about` names
  // what the exchange is about: what the say named, else the area of its first question or
  // settled thing, else its first sentence.
  | {
      readonly what: "say";
      readonly text: string;
      ran: string | null;
      readonly exchange: number;
      about: string;
    }
  | { readonly what: "answer"; readonly text: string }
  | { readonly what: "settled"; readonly things: SettledThing[] }
  | {
      readonly what: "asked";
      readonly of: string;
      readonly questions: AskedThing[];
      // The questions of the whole talk, as the chat is read to its end.
      readonly talkQuestions: () => readonly AskedThing[];
      // Whether the cards of the talk stand in this line, the last one of the talk.
      deck: boolean;
    }
  | { readonly what: "later"; readonly things: LaterThing[] }
  | { readonly what: "withdrawn"; readonly things: string[] }
  | { readonly what: "check"; readonly findings: readonly string[] }
  | { readonly what: "missed"; readonly findings: string[] }
  | { readonly what: "done"; readonly task: TalkTask; readonly left: readonly string[] };
export type TalkLine = TalkWhat & {
  readonly kind: "talk";
  readonly id: string;
  // The entry of the chat it is read from.
  readonly from: string;
  readonly at: string;
};

const TOOLS: readonly string[] = [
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
];

// Reads the entries of a chat one after another and gives each talk call its lines.
export function talkLines() {
  // The talk that runs, by its plan and task.
  let running: string | null = null;
  // The talks that started once.
  const begun = new Set<string>();
  // What each key names, as it was settled or asked last.
  const named = new Map<string, string>();
  // The keys that were taken back, each with the line that says so.
  const taken = new Map<string, Extract<TalkLine, { what: "withdrawn" }>>();
  let last: TalkLine | null = null;
  // What the planning session laid out in the turn that runs, and the exchange that runs: its
  // message, whether it is named, and its plan and task.
  let said: Extract<TalkLine, { what: "say" }> | null = null;
  let exchange: { line: Extract<TalkLine, { what: "say" }>; named: boolean; talk: string } | null =
    null;
  const nameExchange = (talk: string, area: string) => {
    if (!exchange || exchange.named || exchange.talk !== talk) return;
    exchange.line.about = area;
    exchange.named = true;
  };
  const exchanges = new Map<string, number>();
  // The questions of each talk, and the line that holds its cards.
  const books = new Map<string, ReturnType<typeof askedBook<AskedThing>>>();
  const deckLines = new Map<string, Extract<TalkLine, { what: "asked" }>>();
  const bookOf = (talk: string) => {
    const kept = books.get(talk) ?? askedBook<AskedThing>();
    books.set(talk, kept);
    return kept;
  };
  // A key in quotation marks, as a check names a thing or a question.
  const plain = (text: string) =>
    text.replace(/([“‘'"`])([a-z0-9-]+)([”’'"`])/gu, (all, _open, key: string) => {
      const name = named.get(key);
      return name === undefined ? all : `“${name}”`;
    });

  // Whether a key comes back after it was taken back; the line that took it back lets it go.
  const again = (key: string) => {
    const line = taken.get(key);
    if (!line) return false;
    const at = line.things.indexOf(named.get(key) ?? "");
    if (at !== -1) line.things.splice(at, 1);
    taken.delete(key);
    return true;
  };

  // The new lines of one entry: none where it joins the line before, null where it is no talk call.
  function take(event: ChatEvent): readonly TalkLine[] | null {
    if (event.kind === "call" && event.tool === "ran" && said) {
      said.ran = ranWords(event);
      said = null;
      return [];
    }
    if (event.kind === "call" && event.tool === "part-again") {
      for (const [talk, book] of books)
        if (talk.startsWith(`${event.part}:`)) {
          book.clear();
          books.delete(talk);
          deckLines.delete(talk);
        }
      for (const talk of exchanges.keys())
        if (talk.startsWith(`${event.part}:`)) exchanges.delete(talk);
      exchange = null;
    }
    if (event.kind === "call" && event.tool === "talk-answer" && event.by === "person") {
      if (event.key !== undefined)
        bookOf(`${event.of}:${event.task}`).reply(event.key, {
          text: event.text,
          ...(event.way === undefined ? {} : { way: event.way }),
        });
      last = null;
      return null;
    }
    if (event.kind !== "call" || !TOOLS.includes(event.tool)) {
      last = null;
      if (event.kind === "call" && event.tool === "part-plan") running = null;
      return null;
    }
    const { id, at } = event;
    const own = event as Call & { readonly of: string; readonly task: TalkTask };
    const lines: TalkLine[] = [];
    const push = (line: TalkWhat) => {
      last = { kind: "talk", id, from: id, at, ...line };
      lines.push(last);
    };
    const talk = `${own.of}:${own.task}`;
    if (running !== talk) {
      running = talk;
      exchange = null;
      named.clear();
      taken.clear();
      lines.push({
        kind: "talk",
        id: `${id}-start`,
        from: id,
        at,
        what: "start",
        task: own.task,
        again: begun.has(talk),
      });
      begun.add(talk);
      last = null;
    }
    switch (event.tool) {
      case "talk-areas":
        push({ what: "areas", areas: event.areas });
        break;
      case "talk-say":
        exchanges.set(talk, (exchanges.get(talk) ?? 0) + 1);
        push({
          what: "say",
          text: event.text,
          ran: null,
          exchange: exchanges.get(talk) ?? 1,
          about: event.about ?? firstSentence(event.text),
        });
        if (last?.what === "say") {
          said = last;
          exchange = { line: last, named: event.about !== undefined, talk };
        }
        break;
      case "talk-answer":
        push({ what: "answer", text: event.text });
        break;
      case "talk-settle": {
        const thing: SettledThing = {
          key: event.key,
          thing: event.thing,
          text: event.text,
          source: event.source,
          assumption: event.assumption === true,
          again: again(event.key) || named.has(event.key),
        };
        named.set(event.key, event.thing);
        nameExchange(talk, event.area);
        if (event.answers !== undefined) bookOf(talk).settle(event.answers);
        if (last?.what === "settled") last.things.push(thing);
        else push({ what: "settled", things: [thing] });
        break;
      }
      case "talk-ask": {
        const question: AskedThing = {
          id,
          key: event.key,
          text: event.text,
          would: event.would,
          again: again(event.key) || named.has(event.key),
          ...(event.ways === undefined ? {} : { ways: event.ways }),
          ...(event.assumed === undefined ? {} : { assumed: event.assumed }),
          withdrawn: false,
          reply: null,
          answered: false,
        };
        const book = bookOf(talk);
        book.ask(question);
        named.set(event.key, event.text);
        nameExchange(talk, event.area);
        if (last?.what === "asked") last.questions.push(question);
        else {
          push({
            what: "asked",
            of: own.of,
            questions: [question],
            talkQuestions: () => book.list(),
            deck: true,
          });
          const before = deckLines.get(talk);
          if (before) before.deck = false;
          const made = lines.at(-1);
          if (made?.what === "asked") deckLines.set(talk, made);
        }
        break;
      }
      case "talk-later": {
        const thing = { id, for: event.for, thing: event.thing };
        if (last?.what === "later") last.things.push(thing);
        else push({ what: "later", things: [thing] });
        break;
      }
      case "talk-withdraw": {
        for (const key of event.keys) bookOf(talk).withdraw(key);
        push({ what: "withdrawn", things: event.keys.flatMap((key) => named.get(key) ?? []) });
        if (last?.what === "withdrawn") for (const key of event.keys) taken.set(key, last);
        break;
      }
      case "talk-check":
        if (event.findings.length > 0) push({ what: "check", findings: event.findings.map(plain) });
        break;
      case "talk-missed": {
        const findings = event.findings.map(plain);
        // A review that follows a review joins its line.
        const before = last?.what === "missed" ? last.findings : null;
        if (before) before.push(...findings.filter((each) => !before.includes(each)));
        else push({ what: "missed", findings });
        break;
      }
      case "talk-done":
        push({ what: "done", task: event.task, left: (event.left ?? []).map(plain) });
        running = null;
        exchange = null;
        break;
    }
    return lines;
  }
  return { take };
}

// Whether a line has something to show: a taking back whose things all came back has not.
export const talkLineShows = (line: TalkLine) =>
  line.what !== "withdrawn" || line.things.length > 0;
