import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { seatOf, talkOf } from "../../shared/talk.ts";
import { listedCall } from "./fixtures.ts";

describe("a planning talk", () => {
  test.each(["another exchange", "a new round"] as const)("clears dispositions on %s", (reset) => {
    const of = "shelf";
    const task = "contract";
    const place = { of, task } as const;
    const events: Listed[] = [];
    const add = (call: PlanRead) => events.push(listedCall(String(events.length), call));
    const left = ["Labels: dropped because packets already have labels"];
    add({ ...place, tool: "talk-done", left });
    expect(talkOf(events, of, task)).toMatchObject({ done: true, left });
    if (reset === "another exchange")
      add({ ...place, tool: "talk-say", text: "Which seeds?", toAsk: ["Season"] });
    else add({ tool: "part-again", part: of, text: "Add bulbs." });
    expect(talkOf(events, of, task)).toMatchObject({ done: false, left: [] });
  });

  test("only the author's message in the plan's chat answers its current exchange", () => {
    const of = "shelf";
    const task = "contract";
    const events: Listed[] = [];
    const add = (call: PlanRead) => events.push(listedCall(String(events.length), call));
    expect(seatOf(events, of)).toBe("agent");
    add({ tool: "talk-seat", of, to: "author" });
    add({ tool: "talk-say", of, task, text: "Which seeds are listed?", toAsk: ["Labels"] });
    const message = {
      id: "reply",
      kind: "message",
      by: "person",
      at: "2026-01-01",
      text: "All seeds.",
    } as const;
    events.push({ ...message, thread: "garden" });
    expect(talkOf(events, of, task).open?.say).toBe("Which seeds are listed?");
    events.push({ ...message, id: "answer", thread: of });
    expect(talkOf(events, of, task).exchanges[0]).toMatchObject({
      answer: "All seeds.",
      by: "author",
    });
    expect(talkOf(events, of, task).open).toBeNull();
    expect(seatOf(events, of)).toBe("author");
  });
});
