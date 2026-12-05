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
  test("falls back to the first sentence of the message, cut at 60 characters", () => {
    const long = `${"word ".repeat(20)}ends. And more.`;
    const lines = read([
      say("s1", "Which colour do the labels have? Think of the season."),
      say("s2", long),
    ]);
    const [first, second] = says(lines);
    expect(first?.about).toBe("Which colour do the labels have?");
    expect(second?.about.length).toBeLessThanOrEqual(61);
    expect(second?.about.endsWith("…")).toBe(true);
  });
  test("counts again from one when the part is taken up again", () => {
    const lines = read([
      say("s1", "One."),
      call("r1", "person", { tool: "part-again", part: "shelf" }),
      say("s2", "Two."),
    ]);
    expect(says(lines).map((line) => line.exchange)).toEqual([1, 1]);
  });
});
