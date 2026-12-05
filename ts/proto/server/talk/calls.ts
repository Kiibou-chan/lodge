// The talk before each task of a plan as calls: the plan's session sends its map of areas, what
// it settles, asks, and sets aside, and what it lays out for the seat; the author chooses who
// sits in her seat.
import { isBuildThread } from "../../shared/building.ts";
import { planningOf, planOn } from "../../shared/plans.ts";
import { questionsOf } from "../../shared/questions.ts";
import { runOf } from "../../shared/run.ts";
import { type Talk, talkOf } from "../../shared/talk.ts";
import {
  type LaterTask,
  TALK_NAMES,
  TALK_TASKS,
  type TalkArea,
  type TalkTask,
} from "../../shared/talkCalls.ts";
import type { ChatLog } from "../chats/log.ts";
import { planOf } from "../chats/planning.ts";
import type { Fresh } from "../chats/types.ts";
import { herWords, quotesHer, takeAnswer } from "./answers.ts";
import { buildAsk } from "./buildAsk.ts";
import { talkNow } from "./current.ts";
import { waysIn } from "./ways.ts";

type Body = Readonly<Record<string, unknown>>;
const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;
const LATER: readonly LaterTask[] = ["plan", "shape", "build"];

const textIn = (body: Body, name: string) => {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "")
    throw new Error(`${String(body["tool"])} needs "${name}" as text`);
  return value.trim();
};
const textsIn = (body: Body, name: string) => {
  const value = body[name] ?? [];
  if (!Array.isArray(value) || value.some((each) => typeof each !== "string"))
    throw new Error(`${String(body["tool"])} takes "${name}" as a list of texts`);
  return value as string[];
};
const optional = (body: Body, name: string) =>
  typeof body[name] === "string" && body[name].trim() !== "" ? body[name].trim() : undefined;
const taskIn = (body: Body): TalkTask => {
  const task = body["task"] as TalkTask;
  if (!TALK_TASKS.includes(task))
    throw new Error(`"task" names the talk: "contract", "plan" for the steps, or "shape"`);
  return task;
};
function areasIn(body: Body): readonly TalkArea[] {
  const value = body["areas"];
  if (!Array.isArray(value) || value.length === 0)
    throw new Error(
      'talk-areas takes "areas" as a list, each with "name", "decides", and "belongs"',
    );
  return (value as Body[]).map((area) => {
    const decides = area["decides"];
    const belongs = area["belongs"];
    if (decides !== "author" && decides !== "session")
      throw new Error('an area says who "decides" in it: "author" or "session"');
    if (!Array.isArray(belongs) || belongs.some((each) => typeof each !== "string"))
      throw new Error(
        'an area names the things that belong to it in "belongs", as a list of texts',
      );
    return {
      name: textIn({ ...area, tool: "an area" }, "name"),
      decides,
      belongs: belongs as string[],
    };
  });
}

function talkIn(log: ChatLog, body: Body) {
  const of = planOf(log, body["of"]).of;
  const task = taskIn(body);
  const talk = talkOf(log.events, of, task);
  if (of !== log.thread)
    throw new Error(`this talk belongs to the planning chat of ${of}: make this call in that chat`);
  if (task === talkNow(log)) return talk;
  const run = runOf(planningOf(log.events), of);
  const earlier = run?.tasks.some((each) => each.level === task && each.state === "done");
  const answering = body["tool"] === "talk-settle" && optional(body, "answers") !== undefined;
  if (!run?.paused && run?.next?.level === task && run.next.state === "waits" && answering)
    return talk;
  // An earlier talk can still receive an answer to a question or withdraw a settled thing or question.
  if (!run?.paused && earlier && (body["tool"] === "talk-withdraw" || answering)) return talk;
  throw new Error(
    `this call is for the talk of the current task, "${talkNow(log) ?? "none"}": set "task" to it`,
  );
}

function dispositions(talk: Talk, body: Body) {
  if (talk.open !== null)
    throw new Error(
      "the last exchange still needs an answer: end your turn after your reply, and the answer arrives with the next one",
    );
  const left = textsIn(body, "left").map((entry) => entry.trim());
  const missing = talk.toAsk.find((matter, index) => {
    const prefix = `${matter.trim()}: `;
    const entry = left[index];
    if (!entry?.startsWith(prefix)) return true;
    const disposition = entry.slice(prefix.length);
    return !(
      talk.settled.some(({ key }) => disposition === `settled ${key}`) ||
      talk.asked.some(({ key }) => disposition === `asked ${key}`) ||
      /^set aside for\s+\S/u.test(disposition) ||
      /^dropped because\s+\S/u.test(disposition)
    );
  });
  if (missing !== undefined || left.length !== talk.toAsk.length)
    throw new Error(
      `give one entry in "left" for each matter, in order, as "matter: settled key", "matter: asked key", "matter: set aside for a later task", or "matter: dropped because of a reason". Matters: ${talk.toAsk.join(", ") || "none"}`,
    );
  return left;
}

export function checkTalkDone(log: ChatLog, body: Body) {
  dispositions(talkIn(log, body), body);
}

// The calls of a session in a plan's talk. Answers undefined for any other tool.
export function talkCall(log: ChatLog, body: Body): unknown {
  const tool = body["tool"];
  if (typeof tool !== "string" || !tool.startsWith("talk-")) return undefined;
  if (isBuildThread(log.thread)) return buildAsk(log, body);
  const talk = talkIn(log, body);
  const own = { ...session, of: talk.of, task: talk.task } as const;
  switch (tool) {
    case "talk-areas":
      return { id: log.put({ ...own, tool, areas: areasIn(body) }).id };
    case "talk-settle": {
      const assumes = optional(body, "assumes");
      const answers = optional(body, "answers");
      for (const key of [assumes, answers])
        if (key !== undefined && !talk.asked.some((each) => each.key === key))
          throw new Error(
            `no question ${key} for the author in this talk: ask it with talk-ask first`,
          );
      if (answers !== undefined) {
        const by = optional(body, "answeredBy") ?? "";
        const words = herWords(log.events, talk.of, talk.task, answers, by);
        if (words === null || !quotesHer(words, textIn(body, "source")))
          throw new Error(
            `question ${answers} is the author's. Settle it with "answers" only together with "answeredBy" and "source". "answeredBy" is the ID of their answer to it, or of a message of theirs after it. "source" quotes that entry's words, at least 12 characters or all of it where shorter, so that the author's words are checked. Until then the question stays open on its assumed answer`,
          );
      }
      const insteadOf = optional(body, "insteadOf");
      const made = log.put({
        ...own,
        tool,
        key: textIn(body, "key"),
        area: textIn(body, "area"),
        thing: textIn(body, "thing"),
        text: textIn(body, "text"),
        source: textIn(body, "source"),
        ...(body["assumption"] === true ? { assumption: true } : {}),
        ...(insteadOf === undefined ? {} : { insteadOf }),
        ...(assumes === undefined ? {} : { assumes }),
        ...(answers === undefined ? {} : { answers, answeredBy: textIn(body, "answeredBy") }),
      });
      return { id: made.id };
    }
    case "talk-ask": {
      const given = waysIn(body);
      const made = log.put({
        ...own,
        tool,
        key: textIn(body, "key"),
        area: textIn(body, "area"),
        text: textIn(body, "text"),
        would: given?.would ?? textIn(body, "would"),
        ...(given === null ? {} : { ways: given.ways, assumed: given.assumed }),
      });
      return { id: made.id };
    }
    case "talk-later": {
      const later = body["for"] as LaterTask;
      if (!LATER.includes(later))
        throw new Error('talk-later says the task it is "for": "plan", "shape", or "build"');
      return { id: log.put({ ...own, tool, for: later, thing: textIn(body, "thing") }).id };
    }
    case "talk-withdraw":
      return { id: log.put({ ...own, tool, keys: textsIn(body, "keys") }).id };
    case "talk-say": {
      if (talk.open !== null)
        throw new Error(
          "what you asked last has no answer yet: end your turn after your reply, and the answer arrives with the next one",
        );
      const about = optional(body, "about");
      return {
        id: log.put({
          ...own,
          tool,
          text: textIn(body, "text"),
          toAsk: textsIn(body, "toAsk"),
          ...(body["raised"] === undefined ? {} : { raised: textsIn(body, "raised") }),
          ...(about === undefined ? {} : { about }),
        }).id,
      };
    }
    case "talk-done": {
      const left = dispositions(talk, body);
      return { id: log.put({ ...own, tool, ...(left.length > 0 ? { left } : {}) }).id };
    }
    default:
      throw new Error(
        `no tool "${tool}" in a talk: use talk-areas, talk-settle, talk-ask, talk-later, talk-withdraw, talk-say, or talk-done`,
      );
  }
}

// Why a task's result cannot be proposed yet for its talk; null where it can.
export function talkTooEarly(log: ChatLog, of: string, task: TalkTask): string | null {
  if (talkOf(log.events, of, task).done) return null;
  const plan = planOn(planningOf(log.events).plans, of);
  // What was proposed before plans had talks is not held back.
  const before =
    task === "plan"
      ? plan?.steps.some((step) => step.state !== "draft")
      : plan?.[task].state === "accepted" || plan?.[task].state === "proposed";
  return before
    ? null
    : `the talk before the ${TALK_NAMES[task]} is not done. State what is open with talk-say. Once nothing is left to ask, send talk-done with "task": "${task}"`;
}

// The author's moves on a plan's talks: who sits in her seat, and an unconfirmed list of detail
// questions set aside, which `hears` puts and answers with a turn. Undefined for any other.
export function talkAct(
  at: ChatLog,
  operation: string,
  body: Body,
  hears: (log: ChatLog, event: Fresh, text: string) => Promise<unknown>,
): Promise<unknown> | undefined {
  if (operation === "chat-talk-answer") return takeAnswer(at, body, hears);
  if (operation !== "chat-talk-seat" && operation !== "chat-questions-drop") return undefined;
  if (at.thread === null)
    throw new Error("Talks happen only in a plan's own chat. Open the plan's chat and try again.");
  if (operation === "chat-talk-seat") {
    const to = body["to"];
    if (to !== "agent" && to !== "author")
      throw new Error("The seat was not changed. Reload the page and try again.");
    at.put({ ...person, tool: "talk-seat", of: at.thread, to });
    return Promise.resolve({});
  }
  const list = questionsOf(at.events, at.thread);
  if (!list.started || list.confirmed)
    throw new Error(
      "The list of detail questions has changed since the page was loaded. Reload the page.",
    );
  return hears(at, { ...person, tool: "questions-drop", of: at.thread }, "");
}
