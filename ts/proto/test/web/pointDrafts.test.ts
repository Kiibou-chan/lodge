import { describe, expect, test } from "bun:test";
import { answerOf, draftOf } from "../../web/screens/chat/pointDrafts.ts";

describe("point drafts", () => {
  test("sends the selected choices before the author's trimmed words", () => {
    expect(answerOf({ picks: ["Pine", "Cedar"], own: "  Use the offcuts.  " })).toBe(
      "Pine\nCedar\nUse the offcuts.",
    );
  });

  test("restores choices and preserves the author's multiline answer", () => {
    expect(
      draftOf({ choices: ["Pine", "Cedar"] }, "Pine\nUse the offcuts.\nSeal the ends."),
    ).toEqual({
      picks: ["Pine"],
      own: "Use the offcuts.\nSeal the ends.",
    });
  });

  test("allows an answer containing only the author's words", () => {
    expect(answerOf({ picks: [], own: "Use the offcuts." })).toBe("Use the offcuts.");
  });
});
