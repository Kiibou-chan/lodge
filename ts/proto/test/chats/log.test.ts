import { describe, expect, test } from "bun:test";
import { chatLog, threadOf } from "../../server/chats/log.ts";
import { approveContract, garden, propose, row } from "./fixtures.ts";

describe("chat log", () => {
  test("keeps plan turn cursors and proposal task links across reload", () => {
    const { log, bed } = garden();
    bed.turns.push({ upTo: log.events.length, conversation: "seed-turn" });
    bed.approvalTasks.set("seed-proposal", { "seed-row": "seed-task" });
    const restored = chatLog(log.project, log.kept());
    expect(restored.turns).toEqual([]);
    expect(threadOf(restored, bed.thread).turns).toEqual(bed.turns);
    expect(restored.approvalTasks.get("seed-proposal")).toEqual({ "seed-row": "seed-task" });
  });

  test("restores the original revision for a saved proposal without a revision field", () => {
    const { log, bed } = garden();
    approveContract(bed);
    row(bed);
    const removed = row(bed);
    const proposal = propose(bed, "plan");
    const reviewed = log.events.find((event) => event.id === proposal);
    if (reviewed?.kind !== "call" || reviewed.tool !== "propose")
      throw new Error("Missing proposal");
    const { revision, ...oldProposal } = reviewed;
    bed.put({
      kind: "call",
      by: "person",
      tool: "take-back",
      what: { kind: "plan", of: bed.thread ?? "" },
      plan: bed.thread ?? "",
      text: "Use one row.",
      also: [],
      events: [removed],
      keep: true,
      branches: [],
    });
    const kept = log.kept();
    const restored = chatLog(log.project, {
      ...kept,
      events: kept.events.map((event) => (event.id === proposal ? oldProposal : event)),
    });
    expect(restored.events.find((event) => event.id === proposal)).toHaveProperty(
      "revision",
      revision,
    );
  });

  test("cut retains earlier turn marks and removes marks for dropped entries", () => {
    const { log, bed } = garden();
    const from = log.events.length;
    bed.turns.push({ upTo: from, conversation: "before" });
    const event = bed.put({ kind: "message", by: "person", text: "Store the seeds" });
    bed.marks.set(event.id, { project: log.project, rows: {}, label: null });
    bed.turns.push({ upTo: from + 1, conversation: "after" });
    log.cut(from);
    expect(log.events).toHaveLength(from);
    expect(bed.marks.has(event.id)).toBe(false);
    expect(bed.turns.map(({ conversation }) => conversation)).toEqual(["before"]);
  });
});
