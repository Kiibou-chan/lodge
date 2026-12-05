import { describe, expect, test } from "bun:test";
import { buildNote, withoutNote } from "../../server/chats/buildNotes.ts";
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
    expect(note).toContain(`${sort}: Sort seeds, asks, held by you`);
    expect(note).toContain(`${label}: Label seeds, waits, for Sort seeds`);
  });

  test("a first turn has no events to report, only the steps", () => {
    const { log, part, sort } = gardenPlan();
    const note = buildNote(threadOf(log, buildThread(part)));
    expect(note).not.toContain("Since your last turn");
    expect(note).toContain(`${sort}: Sort seeds, ready`);
  });

  test("it says whether the build runs without the author", () => {
    expect(withoutNote(true)).toContain("without the author");
    expect(withoutNote(true)).toContain("record");
    expect(withoutNote(false)).toContain("does not run without");
  });
});
