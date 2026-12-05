import { describe, expect, test } from "bun:test";
import { notYet } from "../../server/chats/guard.ts";
import { garden, propose } from "./fixtures.ts";

describe("person's calls during planning", () => {
  test("a working session blocks answering a proposal", () => {
    const { bed } = garden();
    const item = propose(bed, "contract");
    expect(notYet(bed.events, true, "chat-act", { item, accept: true })).toContain("working");
    expect(notYet(bed.events, false, "chat-act", { item, accept: true })).toBeNull();
  });

  test("an open point in a plan prevents acceptance of its contract", () => {
    const { bed } = garden();
    const item = propose(bed, "contract");
    bed.put({ kind: "call", by: "session", tool: "open-point", text: "Which tray?" });
    expect(notYet(bed.events, false, "chat-act", { item, accept: true })).toContain("open points");
  });
});
