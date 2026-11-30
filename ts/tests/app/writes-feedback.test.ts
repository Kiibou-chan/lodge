import { expect, test } from "bun:test";
import { AddOutcome } from "#app";
import { decisionText } from "../core/applying.ts";
import { at, decision, entry } from "../core/builders.ts";
import { MemoryStore } from "./fakes.ts";
import { AREA, FIRST, wired } from "./support.ts";

test("feedback_skips_edited_decisions_which_the_check_refuses", async () => {
  const wordy = decision({
    id: "d-cccccc",
    title: "Wordy",
    statement: Array(100).fill("word").join(" "),
    reasoning: "First part.\n\nSecond part.",
    date: at(5),
  });
  const store = new MemoryStore([
      AREA,
      entry({ id: "s-aaaaaa", area: "storage", title: "Transcripts are kept" }),
      FIRST,
      wordy,
    ]),
    lodge = wired(store);
  const shorter = (await lodge.draft("d-cccccc")).replace("\n\nSecond part.", ""),
    longer = (await lodge.draft("s-aaaaaa")).replace(
      "What holds now.",
      Array(160).fill("word").join(" "),
    );
  const added = await lodge.add([
    ["a.md", shorter],
    ["b.md", longer],
    ["c.md", decisionText("changes:", "  - {entry: s-aaaaaa, action: edit}")],
  ]);
  expect(added.outcome).toBe(AddOutcome.CHECK_FAILED);
  expect(added.check.problems.map((p) => p.check)).toEqual([5]);
  expect(added.feedback.map((f) => f.recordId)).toContain("s-aaaaaa");
  expect(added.feedback.map((f) => f.recordId)).not.toContain("d-cccccc");
});
