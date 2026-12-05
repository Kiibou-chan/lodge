import { describe, expect, test } from "bun:test";
import type { ChatEvent } from "../../web/api/chat.ts";
import { talkLines } from "../../web/screens/chat/talkLines.ts";

const place = { of: "shelf", task: "contract" } as const;
const call = (id: string, by: "person" | "session", rest: Record<string, unknown>) =>
  ({ id, by, kind: "call", at: "2026-01-01", ...place, ...rest }) as unknown as ChatEvent;
const say = (id: string, text: string) =>
  call(id, "session", { tool: "talk-say", text, toAsk: [] });
const settle = (id: string, key: string, area: string) =>
  call(id, "session", {
    tool: "talk-settle",
    key,
    area,
    thing: `Thing ${key}`,
    text: "Text",
    source: "Source",
  });

function read(events: readonly ChatEvent[]) {
  const talks = talkLines();
  return events.flatMap((event) => talks.take(event) ?? []);
}
const says = (lines: ReturnType<typeof read>) =>
  lines.flatMap((line) => (line.what === "say" ? [line] : []));

describe("the exchanges of a talk in the chat", () => {
  test("numbers each message of the planning session as an exchange", () => {
    const lines = read([say("s1", "First."), say("s2", "Second.")]);
    expect(says(lines).map((line) => line.exchange)).toEqual([1, 2]);
  });
  test("names an exchange by the area of the first thing it settled", () => {
    const lines = read([
      say("s1", "Labels come first."),
      settle("t1", "a", "Labels"),
      settle("t2", "b", "Shelves"),
      say("s2", "Now the rest."),
    ]);
    expect(says(lines).map((line) => line.about)).toEqual(["Labels", "Now the rest."]);
  });
  test("falls back to the first sentence of the message", () => {
    const lines = read([say("s1", "Which colour do the labels have? Think of the season.")]);
    expect(says(lines)[0]?.about).toBe("Which colour do the labels have?");
  });
  test("counts again from one when the part is taken up again", () => {
    const lines = read([
      say("s1", "One."),
      call("r1", "person", { tool: "part-again", part: "shelf" }),
      say("s2", "Two."),
    ]);
    expect(says(lines).map((line) => line.exchange)).toEqual([1, 1]);
  });

  test("names an exchange by what its say names first, then by the area of a question, then a settled thing", () => {
    const named = call("s1", "session", {
      tool: "talk-say",
      text: "Labels.",
      toAsk: [],
      about: "The registry and the puzzle file",
    });
    const ask = (id: string, area: string) =>
      call(id, "session", { tool: "talk-ask", key: id, area, text: "Which?", would: "Blue" });
    const lines = read([
      named,
      settle("t1", "a", "Labels"),
      say("s2", "Which colour?"),
      ask("q1", "Colours"),
      settle("t2", "b", "Shelves"),
      say("s3", "Third."),
      settle("t3", "c", "Lids"),
    ]);
    expect(says(lines).map((line) => line.about)).toEqual([
      "The registry and the puzzle file",
      "Colours",
      "Lids",
    ]);
  });
  test("a settle after the part is taken up again does not rename the earlier exchange", () => {
    const lines = read([
      say("s1", "Which colour do the labels have?"),
      call("r1", "person", { tool: "part-again", part: "shelf" }),
      settle("t1", "a", "Shelves"),
    ]);
    expect(says(lines).map((line) => line.about)).toEqual(["Which colour do the labels have?"]);
  });
  test("a settle of another talk, or after the talk is done, does not rename an exchange", () => {
    const other = { of: "shelf", task: "plan" };
    const lines = read([
      say("s1", "First sentence."),
      { ...settle("t1", "a", "Elsewhere"), ...other } as ChatEvent,
      say("s2", "Second sentence."),
      call("d1", "session", { tool: "talk-done" }),
      settle("t2", "b", "Late"),
    ]);
    expect(says(lines).map((line) => line.about)).toEqual(["First sentence.", "Second sentence."]);
  });
  test("answers between says do not number exchanges", () => {
    const lines = read([
      say("s1", "One."),
      call("a1", "session", { tool: "talk-answer", text: "Blue." }),
      call("a2", "person", { tool: "talk-answer", key: "colour", text: "Green." }),
      say("s2", "Two."),
    ]);
    expect(says(lines).map((line) => line.exchange)).toEqual([1, 2]);
  });
  test("the fallback is plain text: links keep their label, names and signs survive", () => {
    const lines = read([
      say("s1", "Does [the registry](https://x.test/r) use `snake_case` when a > b?"),
    ]);
    expect(says(lines)[0]?.about).toBe("Does the registry use snake_case when a > b?");
  });
});
