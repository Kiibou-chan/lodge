import { describe, expect, test } from "bun:test";
import type { ChatLog } from "../../server/chats/log.ts";
import { herWords } from "../../server/talk/answers.ts";
import { talkAct, talkCall } from "../../server/talk/calls.ts";
import { talkOf } from "../../shared/talk.ts";
import { garden } from "../chats/fixtures.ts";

const WAYS = [
  { text: "Blue labels", means: "Every packet gets a blue label." },
  { text: "Green labels", means: "Packets are told apart by season." },
];

function asking(log: ChatLog, extra: Record<string, unknown> = {}) {
  return talkCall(log, {
    tool: "talk-ask",
    of: log.thread,
    task: "contract",
    key: "colour",
    area: "Labels",
    text: "Which colour?",
    ...extra,
  });
}
const heard: string[] = [];
const hears = async (log: ChatLog, event: Parameters<ChatLog["put"]>[0], text: string) => {
  heard.push(text);
  log.put(event);
  return {};
};
const answer = (log: ChatLog, body: Record<string, unknown>) =>
  talkAct(log, "chat-talk-answer", { thread: log.thread, ...body }, hears);
const settle = (log: ChatLog, source: string, answeredBy?: string) =>
  talkCall(log, {
    tool: "talk-settle",
    of: log.thread,
    task: "contract",
    key: "blue",
    area: "Labels",
    thing: "Label colour",
    text: "Use blue.",
    source,
    answers: "colour",
    ...(answeredBy === undefined ? {} : { answeredBy }),
  });
const hersSaying = (log: ChatLog, text: string) =>
  log.put({ kind: "message", by: "person", text }).id;

describe("talk-ask with ways", () => {
  test("keeps the ways and the assumed one, and takes would from it", () => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 1 });
    expect(talkOf(bed.events, bed.thread, "contract").asked[0]).toMatchObject({
      ways: WAYS,
      assumed: 1,
      would: "Green labels",
    });
  });
  test("accepts a would equal to the assumed way", () => {
    const { bed } = garden();
    expect(asking(bed, { ways: WAYS, assumed: 0, would: "Blue labels" })).toHaveProperty("id");
  });
  test("refuses a would that is not the assumed way", () => {
    const { bed } = garden();
    expect(() => asking(bed, { ways: WAYS, assumed: 0, would: "Red labels" })).toThrow("assumed");
  });
  test("works without ways as before", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    expect(talkOf(bed.events, bed.thread, "contract").asked[0]?.ways).toBeUndefined();
  });
  test("refuses no would without ways", () => {
    const { bed } = garden();
    expect(() => asking(bed)).toThrow('"would"');
  });
  test.each([
    ["one way", { ways: [WAYS[0]], assumed: 0 }],
    ["five ways", { ways: [...WAYS, ...WAYS, WAYS[0]], assumed: 0 }],
    ["no assumed", { ways: WAYS }],
    ["assumed out of range", { ways: WAYS, assumed: 2 }],
    ["assumed not a whole number", { ways: WAYS, assumed: 0.5 }],
    ["a way without means", { ways: [WAYS[0], { text: "Green labels" }], assumed: 0 }],
    ["a way with empty text", { ways: [WAYS[0], { text: " ", means: "Nothing." }], assumed: 0 }],
    ["two ways with the same text", { ways: [WAYS[0], WAYS[0]], assumed: 0 }],
    ["ways not a list", { ways: "blue", assumed: 0 }],
    ["assumed without ways", { would: "Use blue.", assumed: 0 }],
  ])("refuses %s", (_name, extra) => {
    const { bed } = garden();
    expect(() => asking(bed, extra)).toThrow();
  });
});

describe("chat-talk-answer", () => {
  test("puts her chosen way as a person event", async () => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 0 });
    await answer(bed, { key: "colour", way: 1 });
    expect(bed.events.at(-1)).toMatchObject({
      by: "person",
      tool: "talk-answer",
      of: bed.thread,
      task: "contract",
      key: "colour",
      text: "Green labels",
      way: 1,
    });
  });
  test("puts her own words without a way", async () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    await answer(bed, { key: "colour", text: "  Yellow.  " });
    const put = bed.events.at(-1);
    expect(put).toMatchObject({ tool: "talk-answer", key: "colour", text: "Yellow." });
    expect(put).not.toHaveProperty("way");
  });
  test("marks the question as answered by her", async () => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 0 });
    await answer(bed, { key: "colour", way: 0 });
    expect(talkOf(bed.events, bed.thread, "contract").asked[0]?.reply).toEqual({
      text: "Blue labels",
      way: 0,
    });
  });
  test("refuses an unknown key", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    expect(() => answer(bed, { key: "size", text: "Big." })).toThrow("question");
  });
  test("refuses a second answer", async () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    await answer(bed, { key: "colour", text: "Yellow." });
    expect(() => answer(bed, { key: "colour", text: "Red." })).toThrow("already");
  });
  test.each([
    ["a way out of range", { way: 5 }],
    ["a negative way", { way: -1 }],
    ["both a way and text", { way: 0, text: "Yellow." }],
    ["neither", {}],
    ["blank text", { text: "  " }],
  ])("refuses %s", (_name, extra) => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 0 });
    expect(() => answer(bed, { key: "colour", ...extra })).toThrow();
  });
  test("refuses a way for a question without ways", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    expect(() => answer(bed, { key: "colour", way: 0 })).toThrow("no answers to choose from");
  });
});

const BLUE = "Blue, please. It is “the best” choice.";

describe("talk-settle with answers", () => {
  test("is refused without answeredBy", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    hersSaying(bed, BLUE);
    expect(() => settle(bed, "Blue, please")).toThrow("the author's");
  });
  test("is refused with an ID that is no entry of the chat", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    hersSaying(bed, BLUE);
    expect(() => settle(bed, "Blue, please", "nothing")).toThrow("the author's");
  });
  test("is refused with a message of the session", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    const id = bed.put({ kind: "message", by: "session", text: BLUE }).id;
    expect(() => settle(bed, "Blue, please", id)).toThrow("the author's");
  });
  test("is refused with a message from before the question", () => {
    const { bed } = garden();
    const id = hersSaying(bed, BLUE);
    asking(bed, { would: "Use blue." });
    expect(() => settle(bed, "Blue, please", id)).toThrow("the author's");
  });
  test("is refused with her answer to another question", async () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    asking(bed, { key: "size", text: "Which size?", would: "Small." });
    await answer(bed, { key: "size", text: "Large, please." });
    const id = bed.events.at(-1)?.id ?? "";
    expect(() => settle(bed, "Large, please.", id)).toThrow("the author's");
  });
  test("is refused with a source that is not in that entry", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    const id = hersSaying(bed, BLUE);
    expect(() => settle(bed, "Green, please", id)).toThrow("the author's");
  });
  test("is refused with a short piece of a longer message", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    const id = hersSaying(bed, "Go on, settle them for me.");
    expect(() => settle(bed, "Go on", id)).toThrow("the author's");
  });
  test("is accepted with a short message quoted whole", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    const id = hersSaying(bed, "Blue.");
    expect(settle(bed, "Blue.", id)).toHaveProperty("id");
  });
  test("is accepted with a long enough piece, quotes folded", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    const id = hersSaying(bed, BLUE);
    expect(settle(bed, 'It is "the best" choice', id)).toHaveProperty("id");
  });
  test("is accepted with her talk-answer and its text", async () => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 1 });
    await answer(bed, { key: "colour", way: 0 });
    const id = bed.events.at(-1)?.id ?? "";
    expect(settle(bed, "Blue labels", id)).toHaveProperty("id");
  });
  test("assumes stays open to the session", () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    expect(
      talkCall(bed, {
        tool: "talk-settle",
        of: bed.thread,
        task: "contract",
        key: "blue",
        area: "Labels",
        thing: "Label colour",
        text: "Use blue.",
        source: "Assumed",
        assumes: "colour",
      }),
    ).toHaveProperty("id");
  });
});

describe("answeredBy across chats and talks", () => {
  const event = (extra: Record<string, unknown>) =>
    ({ id: "m", at: "2026-01-01", by: "person", kind: "message", text: BLUE, ...extra }) as never;
  const ask = {
    id: "q",
    at: "2026-01-01",
    by: "session",
    kind: "call",
    tool: "talk-ask",
    of: "shelf",
    task: "contract",
    key: "colour",
  } as never;
  test("a message of hers in another chat does not count", () => {
    expect(
      herWords([ask, event({ thread: "bed" })], "shelf", "contract", "colour", "m"),
    ).toBeNull();
  });
  test("a message of hers in the plan's chat counts", () => {
    expect(herWords([ask, event({ thread: "shelf" })], "shelf", "contract", "colour", "m")).toBe(
      BLUE,
    );
  });
  test("an answer of hers to a question of another plan does not count", () => {
    const answered = event({
      kind: "call",
      tool: "talk-answer",
      of: "bed",
      task: "contract",
      key: "colour",
    });
    expect(herWords([ask, answered], "shelf", "contract", "colour", "m")).toBeNull();
  });
  test("the same key asked in a later talk does not move the earlier question", () => {
    const answered = event({
      kind: "call",
      tool: "talk-answer",
      of: "shelf",
      task: "contract",
      key: "colour",
    });
    const later = { ...(ask as object), id: "q2", task: "plan" } as never;
    expect(herWords([ask, answered, later], "shelf", "contract", "colour", "m")).toBe(BLUE);
  });
});

describe("chat-talk-answer in the chat", () => {
  test("starts the turn with the text of the reply", async () => {
    const { bed } = garden();
    asking(bed, { ways: WAYS, assumed: 0 });
    heard.length = 0;
    await answer(bed, { key: "colour", way: 1 });
    expect(heard).toEqual(["Green labels"]);
  });
  test("a question of an earlier talk is answered where the current talk is another", async () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    bed.put({
      kind: "call",
      by: "session",
      of: bed.thread,
      task: "plan",
      tool: "talk-ask",
      key: "colour",
      area: "Rows",
      text: "Which rows?",
      would: "None.",
    } as never);
    await answer(bed, { key: "colour", text: "Yellow." });
    expect(bed.events.at(-1)).toMatchObject({ task: "contract", text: "Yellow." });
  });
  test("asking the key afresh after her answer opens it to an answer again", async () => {
    const { bed } = garden();
    asking(bed, { would: "Use blue." });
    await answer(bed, { key: "colour", text: "Yellow." });
    asking(bed, { text: "Which tone?", would: "Light." });
    await answer(bed, { key: "colour", text: "Dark." });
    expect(bed.events.at(-1)).toMatchObject({ text: "Dark." });
  });
});
