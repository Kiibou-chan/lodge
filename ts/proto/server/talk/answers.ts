// The author's answers to the questions a talk asks her: the operation that takes one, and the
// check that an answer settled with `answers` is hers.

import { isOpen } from "../../shared/askedBook.ts";
import { isBuildThread } from "../../shared/building.ts";
import { isCall, type Listed } from "../../shared/planCalls.ts";
import { visible } from "../../shared/takeback.ts";
import { talkOf } from "../../shared/talk.ts";
import { type AskedIn, TALK_TASKS, type TalkTask } from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";
import type { Fresh } from "../chats/types.ts";
import { talkNow } from "./current.ts";

type Body = Readonly<Record<string, unknown>>;
type Hears = (log: ChatLog, event: Fresh, text: string) => Promise<unknown>;

const fold = (text: string) =>
  text
    .replace(/[‘’‚‛]/gu, "'")
    .replace(/[“”„‟]/gu, '"')
    .trim();

// The words of her entry `id` as an answer to the question `key` of a talk: her talk-answer to
// it, or a message of hers in the plan's chat, after the question was last asked; null where the
// entry is not that.
export function herWords(
  events: readonly Listed[],
  of: string,
  task: TalkTask,
  key: string,
  id: string,
): string | null {
  const own = visible(events);
  const asked = own.findLastIndex(
    (event) =>
      isCall(event, "talk-ask") && event.of === of && event.task === task && event.key === key,
  );
  const entry = own.slice(asked + 1).find((event) => event.id === id);
  if (!entry || entry.by !== "person") return null;
  if (isCall(entry, "talk-answer"))
    return entry.of === of && entry.task === task && entry.key === key ? entry.text : null;
  const message = entry as Listed & { readonly text?: string };
  return entry.kind === "message" && entry.thread === of ? (message.text ?? null) : null;
}

const SOURCE_MIN = 12;
// Whether `source` is one contiguous part of her words, at least SOURCE_MIN characters of them
// or all of them where they are shorter.
export function quotesHer(words: string, source: string) {
  const quoted = fold(source);
  const hers = fold(words);
  return (
    quoted !== "" && hers.includes(quoted) && quoted.length >= Math.min(SOURCE_MIN, hers.length)
  );
}

function questionOf(log: ChatLog, of: string, key: unknown) {
  const current = talkNow(log);
  const tasks: readonly AskedIn[] = isBuildThread(of)
    ? ["build"]
    : current === null
      ? TALK_TASKS
      : [current, ...TALK_TASKS.filter((t) => t !== current)];
  const found = tasks.flatMap((task) => {
    const asked = talkOf(log.events, of, task).asked.find((each) => each.key === key);
    return asked ? [{ task, asked }] : [];
  });
  const question = found.find((each) => isOpen(each.asked)) ?? found[0];
  if (!question) throw new Error("This question is no longer in the talk. Reload the page.");
  return question;
}

function replyIn(body: Body, ways: readonly { readonly text: string }[] | undefined) {
  const way = body["way"];
  const text = typeof body["text"] === "string" ? body["text"].trim() : "";
  if ((way === undefined) === (text === ""))
    throw new Error("Choose one of the answers, or write your own.");
  if (way === undefined) return { text } as const;
  const chosen = typeof way === "number" ? ways?.[way] : undefined;
  if (ways === undefined)
    throw new Error("This question has no answers to choose from. Write your own answer instead.");
  if (!chosen) throw new Error("This answer is no longer offered. Reload the page.");
  return { text: chosen.text, way: way as number } as const;
}

// The author's answer to a question of the talk, put in the plan's chat; her answer starts a turn
// of the plan's session as her message would.
export function takeAnswer(at: ChatLog, body: Body, hears: Hears) {
  const of = at.thread;
  if (of === null)
    throw new Error("Talks happen only in a plan's own chat. Open the plan's chat and try again.");
  const { task, asked } = questionOf(at, of, body["key"]);
  if (!isOpen(asked)) throw new Error("You have already answered this question.");
  const reply = replyIn(body, asked.ways);
  const event: Fresh = {
    kind: "call",
    by: "person",
    tool: "talk-answer",
    of,
    task,
    key: asked.key,
    ...reply,
  };
  return hears(at, event, reply.text);
}
