import { describe, expect, test } from "bun:test";
import { chatLog } from "../../server/chats/log.ts";
import { askedNow, chatOf, openPoints, waitingPoints } from "../../server/chats/points.ts";

describe("open points", () => {
  test("a deferred point moves to its part's chat when its plan starts", () => {
    const log = chatLog("garden");
    const point = log.put({
      kind: "call",
      by: "session",
      tool: "open-point",
      text: "Which shelf holds the seeds?",
      later: true,
    });
    const part = log.put({
      kind: "call",
      by: "session",
      tool: "part",
      name: "Seed shelf",
      text: "Store the seeds",
      records: [],
      points: [point.id],
    }).id;
    expect(waitingPoints(log.events).map(({ id }) => id)).toEqual([point.id]);
    expect(askedNow(log.events)).toHaveLength(0);
    log.put({ kind: "call", by: "person", tool: "part-plan", part, task: "task-shelf" });
    const [asked] = askedNow(log.events);
    expect(asked?.id).toBe(point.id);
    expect(asked && chatOf(log, asked)).toBe(part);
  });

  test("settling a point removes it from the open list", () => {
    const log = chatLog("garden");
    const { id } = log.put({
      kind: "call",
      by: "session",
      tool: "open-point",
      text: "Which shelf?",
    });
    log.put({
      kind: "call",
      by: "session",
      tool: "settle-point",
      point: id,
      reason: "The seed shelf is marked.",
    });
    expect(openPoints(log.events)).toEqual([]);
  });
});
