import { describe, expect, test } from "bun:test";
import { wrongChat } from "../../server/chats/place.ts";
import { approveContract, garden, propose, row } from "./fixtures.ts";

describe("planning chat ownership", () => {
  test("a parent only writes a subpart contract before the subpart has its own plan", () => {
    const { bed } = garden();
    const subpart = row(bed, true);
    const body = { tool: "contract", of: subpart };
    expect(wrongChat(bed, body)).toBeNull();
    approveContract(bed);
    const proposal = propose(bed, "plan");
    bed.put({
      kind: "call",
      by: "person",
      tool: "answer",
      proposal,
      accept: true,
      made: "task-bed",
      tasks: { [subpart]: "task-shelf" },
    });
    expect(wrongChat(bed, body)).toContain("own planning chat");
  });

  test("a term is recorded in the project's chat and not in a plan's", () => {
    const { log, bed } = garden();
    const body = { tool: "term", word: "tray", means: "A flat box." };
    expect(wrongChat(log, body)).toBeNull();
    expect(wrongChat(bed, body)).toContain("pass-on");
  });
});
