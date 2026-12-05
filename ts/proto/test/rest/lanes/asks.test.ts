import { describe, expect, test } from "bun:test";
import { askedIn, authorBars } from "../../../server/lanes/asks.ts";
import { event } from "../fixture.ts";

const session = { kind: "call", by: "session" } as const;

describe("author lanes", () => {
  test("groups overlapping asks and shows only outstanding asks in an open bar", () => {
    const first = event("shelf", { ...session, tool: "open-point", text: "Which shelf?" }, 1);
    const second = event("jars", { ...session, tool: "open-point", text: "How many jars?" }, 2);
    const response = event(
      "mira-answer",
      {
        kind: "call",
        by: "person",
        tool: "respond",
        answers: [{ point: "shelf", text: "The top shelf." }],
      },
      3,
    );
    const events = [first, second, response];
    const asked = askedIn(events, events);
    expect(asked.map(({ to }) => to)).toEqual([response.at, null]);
    expect(authorBars(asked)).toEqual([
      {
        kind: "author",
        from: first.at,
        to: null,
        text: "How many jars?",
        asks: [{ kind: "point", id: "jars", text: "How many jars?" }],
      },
    ]);
  });
});
