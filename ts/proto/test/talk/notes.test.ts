import { describe, expect, test } from "bun:test";
import { talkStands } from "../../server/talk/notes.ts";
import type { PlanRead } from "../../shared/planCalls.ts";
import { talkOf } from "../../shared/talk.ts";
import { listedCall } from "../shared/fixtures.ts";

const place = { of: "shelf", task: "contract" } as const;
const ask: PlanRead = {
  ...place,
  tool: "talk-ask",
  key: "colour",
  area: "Labels",
  text: "Which colour?",
  would: "Blue labels",
  ways: [
    { text: "Blue labels", means: "Every packet gets a blue label." },
    { text: "Green labels", means: "Packets are told apart by season." },
  ],
  assumed: 0,
};
const reply: PlanRead = {
  ...place,
  tool: "talk-answer",
  key: "colour",
  text: "Green labels",
  way: 1,
};
const lines = (...calls: readonly [PlanRead, "person" | "session"][]) =>
  talkStands(
    talkOf(
      calls.map(([call, by], index) => listedCall(`e${index}`, call, by)),
      "shelf",
      "contract",
    ),
  ).join("\n");

describe("the note of a talk", () => {
  test("lists the ways with what they mean and the assumed one", () => {
    const note = lines([ask, "session"]);
    expect(note).toContain("Blue labels (Every packet gets a blue label.; assumed)");
    expect(note).toContain("Green labels (Packets are told apart by season.)");
    expect(note).toContain("Until then: Blue labels");
  });
  test("gives her answer, and no longer what holds until she answers", () => {
    const note = lines([ask, "session"], [reply, "person"]);
    expect(note).toContain("The author answered: Green labels");
    expect(note).not.toContain("Until then");
  });
});
