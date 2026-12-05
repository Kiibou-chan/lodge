import { describe, expect, test } from "bun:test";
import { chatLog } from "../../server/chats/log.ts";
import { termCall } from "../../server/chats/termCalls.ts";
import { termsRead } from "../../server/chats/termRead.ts";
import { dayOf } from "../../shared/terms.ts";

describe("the terms, as a session reads them", () => {
  test("gives each current term with its meaning, source, who settled it, and the records that use it", () => {
    const log = chatLog("shelf");
    log.put({
      kind: "call",
      by: "session",
      tool: "add",
      record: "d-1",
      entry: "s-1",
      title: "Trays are labelled",
      text: "Each tray has a name.",
      area: "Beds",
      basis: "said",
    });
    const made = termCall(log, {
      tool: "term",
      word: "tray",
      means: "A flat box.",
      from: ["d-1"],
      area: "Beds",
    }) as { id: string };
    expect(termsRead(log.events)).toEqual([
      {
        id: made.id,
        word: "tray",
        means: "A flat box.",
        area: "Beds",
        from: ["d-1"],
        settledBy: "the session",
        settledOn: dayOf(log.events.at(-1)?.at ?? ""),
        usedBy: ["s-1"],
      },
    ]);
  });

  test("is empty where no term was recorded", () => {
    expect(termsRead(chatLog("shelf").events)).toEqual([]);
  });
});
