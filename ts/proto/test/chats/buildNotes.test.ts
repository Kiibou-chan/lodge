import { describe, expect, test } from "bun:test";
import { buildNote } from "../../server/chats/buildNotes.ts";
import { threadOf } from "../../server/chats/log.ts";
import { buildThread } from "../../shared/building.ts";
import { gardenPlan } from "../shared/garden.ts";

const session = { kind: "call", by: "session" } as const;

describe("what the coordinator is told at the start of a turn", () => {
  test("the steps as they stand and what happened since its last turn", () => {
    const { log, part, sort, label } = gardenPlan();
    const build = threadOf(log, buildThread(part));
    build.turns.push({ upTo: log.events.length, conversation: "c1" });
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    const note = buildNote(build);
    expect(note).toContain("Since your last turn:");
    expect(note).toContain("Sort seeds: the builder asks: Which tray?");
    expect(note).toContain(`${sort}: Sort seeds, asks, you have its question`);
    expect(note).toContain(`${label}: Label seeds, waits, for Sort seeds`);
  });

  test("a first turn has no events to report, only the steps", () => {
    const { log, part, sort } = gardenPlan();
    const note = buildNote(threadOf(log, buildThread(part)));
    expect(note).not.toContain("Since your last turn");
    expect(note).toContain(`${sort}: Sort seeds, ready`);
  });

  test("a merge that stopped is told with the steps", () => {
    const { log, part } = gardenPlan();
    log.put({
      ...session,
      tool: "merge",
      part,
      branch: "b",
      outcome: "conflict",
      text: "CONFLICT",
      files: [],
    });
    expect(buildNote(threadOf(log, buildThread(part)))).toContain("Seed shelf: conflict: CONFLICT");
  });
});
