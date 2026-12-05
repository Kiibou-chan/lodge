import { describe, expect, test } from "bun:test";
import type { ChatEvent } from "../../web/api/chat.ts";
import { talkLines } from "../../web/screens/chat/talkLines.ts";

const WAYS = [
  { text: "Blue labels", means: "Every packet gets a blue label." },
  { text: "Green labels", means: "Packets are told apart by season." },
];
const call = (id: string, by: "person" | "session", rest: Record<string, unknown>) =>
  ({
    id,
    by,
    kind: "call",
    at: "2026-01-01",
    of: "shelf",
    task: "contract",
    ...rest,
  }) as unknown as ChatEvent;
const ask = (id: string, rest: Record<string, unknown> = {}) =>
  call(id, "session", {
    tool: "talk-ask",
    key: "colour",
    area: "Labels",
    text: "Which colour?",
    would: "Blue labels",
    ways: WAYS,
    assumed: 0,
    ...rest,
  });
const answer = (key = "colour") =>
  call("p1", "person", { tool: "talk-answer", key, text: "Blue labels", way: 0 });

function read(events: readonly ChatEvent[]) {
  const talks = talkLines();
  return events.flatMap((event) => talks.take(event) ?? []);
}
const questionsOf = (lines: ReturnType<typeof read>) =>
  lines.flatMap((line) => (line.what === "asked" ? line.questions : []));
const askLines = (lines: ReturnType<typeof read>) =>
  lines.flatMap((line) => (line.what === "asked" ? [line] : []));

describe("a question asked again, an earlier talk, and the counter", () => {
  test("a key asked again leaves one open question", () => {
    const questions = questionsOf(read([ask("a1"), ask("a2", { text: "Which tone?" })]));
    expect(questions.map((each) => each.withdrawn)).toEqual([true, false]);
  });
  test("a key asked again after her answer is open again", () => {
    const questions = questionsOf(read([ask("a1"), answer(), ask("a2", { text: "Which tone?" })]));
    expect(questions[1]).toMatchObject({ reply: null, answered: false, withdrawn: false });
  });
  test("her answer reaches a question of an earlier talk after a later talk starts", () => {
    const later = ask("a2", { task: "plan", key: "rows", text: "Rows?" });
    const questions = questionsOf(read([ask("a1"), later, answer()]));
    expect(questions.find((each) => each.key === "colour")?.reply).toMatchObject({ way: 0 });
    expect(questions.find((each) => each.key === "rows")?.reply).toBeNull();
  });
  test("a new round of the part leaves its earlier questions closed", () => {
    const again = {
      id: "r1",
      by: "person",
      kind: "call",
      at: "2026-01-01",
      tool: "part-again",
      part: "shelf",
      text: "More.",
    } as unknown as ChatEvent;
    expect(questionsOf(read([ask("a1"), again]))[0]?.withdrawn).toBe(true);
  });
  test("the cards stand in the last line of the talk and count all its open questions", () => {
    const between = call("s1", "session", { tool: "talk-later", for: "plan", thing: "Rows." });
    const lines = askLines(read([ask("a1"), between, ask("a2", { key: "size" })]));
    expect(lines.map((line) => line.deck)).toEqual([false, true]);
    expect(lines[1]?.talkQuestions().map((each) => each.key)).toEqual(["colour", "size"]);
  });
});
