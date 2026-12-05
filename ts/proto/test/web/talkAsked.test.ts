import { describe, expect, test } from "bun:test";
import { startsTurn } from "../../server/chats/instead.ts";
import type { ChatEvent } from "../../web/api/chat.ts";
import { talkLines } from "../../web/screens/chat/talkLines.ts";

const WAYS = [
  { text: "Blue labels", means: "Every packet gets a blue label." },
  { text: "Green labels", means: "Packets are told apart by season." },
];
const place = { of: "shelf", task: "contract" } as const;
const call = (id: string, by: "person" | "session", rest: Record<string, unknown>) =>
  ({ id, by, kind: "call", at: "2026-01-01", ...place, ...rest }) as unknown as ChatEvent;
const asked = call("a1", "session", {
  tool: "talk-ask",
  key: "colour",
  area: "Labels",
  text: "Which colour?",
  would: "Blue labels",
  ways: WAYS,
  assumed: 0,
});

function read(events: readonly ChatEvent[]) {
  const talks = talkLines();
  return events.flatMap((event) => talks.take(event) ?? []);
}
const questionsOf = (lines: ReturnType<typeof read>) =>
  lines.flatMap((line) => (line.what === "asked" ? line.questions : []));

describe("the lines of a question with ways", () => {
  test("keeps its ways and the plan it is asked in", () => {
    const lines = read([asked]);
    expect(lines.find((line) => line.what === "asked")).toMatchObject({ of: "shelf" });
    expect(questionsOf(lines)[0]).toMatchObject({ ways: WAYS, assumed: 0, reply: null });
  });
  test("marks the question with her answer and leaves the answer to a quiet line", () => {
    const answer = call("p1", "person", {
      tool: "talk-answer",
      key: "colour",
      text: "Green labels",
      way: 1,
    });
    const talks = talkLines();
    const lines = [asked, answer].flatMap((event) => talks.take(event) ?? []);
    expect(talks.take(answer)).toBeNull();
    expect(questionsOf(lines)[0]?.reply).toEqual({ text: "Green labels", way: 1 });
  });
  test("marks the question answered when a settled thing answers it", () => {
    const settled = call("s1", "session", {
      tool: "talk-settle",
      key: "blue",
      area: "Labels",
      thing: "Label colour",
      text: "Use green.",
      source: "Green, please",
      answers: "colour",
    });
    expect(questionsOf(read([asked, settled]))[0]?.answered).toBe(true);
  });
  test("marks a taken-back question", () => {
    const back = call("w1", "session", { tool: "talk-withdraw", keys: ["colour"] });
    expect(questionsOf(read([asked, back]))[0]?.withdrawn).toBe(true);
  });
});

describe("what starts a turn", () => {
  test("her answer to a question does, the answer of the session in her seat does not", () => {
    expect(
      startsTurn(call("p1", "person", { tool: "talk-answer", key: "colour", text: "Blue." })),
    ).toBe(true);
    expect(startsTurn(call("p2", "session", { tool: "talk-answer", text: "Blue." }))).toBe(false);
  });
});
