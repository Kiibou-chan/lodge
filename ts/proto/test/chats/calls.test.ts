import { describe, expect, test } from "bun:test";
import { talkCall } from "../../server/talk/calls.ts";
import { talksSoFar } from "../../server/talk/notes.ts";
import { garden, propose, writeContract } from "./fixtures.ts";

describe("talk calls", () => {
  test("keeps the words that name the matter of a say, and takes a say without them", () => {
    const { bed } = garden();
    const place = { of: bed.thread, task: "contract" };
    const first = talkCall(bed, {
      ...place,
      tool: "talk-say",
      text: "Where do labels go?",
      toAsk: [],
      about: " The registry and the puzzle file ",
    });
    expect(bed.events.find((event) => event.id === (first as { id: string }).id)).toMatchObject({
      about: "The registry and the puzzle file",
    });
    bed.put({ kind: "message", by: "person", text: "On the front" });
    const second = talkCall(bed, { ...place, tool: "talk-say", text: "And the lid?", toAsk: [] });
    expect(
      bed.events.find((event) => event.id === (second as { id: string }).id),
    ).not.toHaveProperty("about");
  });
  test("refuses a shape exchange while the contract is current", () => {
    const { bed } = garden();
    expect(() =>
      talkCall(bed, {
        tool: "talk-say",
        of: bed.thread,
        task: "shape",
        text: "Where do labels go?",
      }),
    ).toThrow("current");
  });
  test("settles an existing question while the current proposal waits", () => {
    const { bed } = garden();
    const place = { of: bed.thread, task: "contract" };
    talkCall(bed, {
      ...place,
      tool: "talk-ask",
      key: "colour",
      area: "Labels",
      text: "Which colour?",
      would: "Use blue.",
    });
    writeContract(bed);
    propose(bed, "contract");
    expect(() =>
      talkCall(bed, { ...place, tool: "talk-say", text: "Where do labels go?" }),
    ).toThrow("current");
    const answeredBy = bed.put({ kind: "message", by: "person", text: "Blue, please." }).id;
    expect(
      talkCall(bed, {
        ...place,
        tool: "talk-settle",
        key: "blue",
        answers: "colour",
        area: "Labels",
        thing: "Label colour",
        text: "Use blue.",
        source: "Blue, please",
        answeredBy,
      }),
    ).toHaveProperty("id");
  });
  test("refuses completion while an exchange is unanswered", () => {
    const { bed } = garden();
    const place = { of: bed.thread, task: "contract" };
    talkCall(bed, {
      ...place,
      tool: "talk-say",
      text: "Where do labels go?",
      toAsk: ["Label colour"],
    });
    expect(() => talkCall(bed, { ...place, tool: "talk-done", left: [""] })).toThrow("answer");
  });
  test("refuses empty dispositions even after the exchange is answered", () => {
    const { bed } = garden();
    const place = { of: bed.thread, task: "contract" };
    talkCall(bed, {
      ...place,
      tool: "talk-say",
      text: "Where do labels go?",
      toAsk: ["Label colour"],
    });
    bed.put({ kind: "message", by: "person", text: "On the front" });
    expect(() => talkCall(bed, { ...place, tool: "talk-done", left: [""] })).toThrow(
      "Label colour",
    );
  });
  test("completed talk notes retain what happened to each listed matter", () => {
    const { bed } = garden();
    const place = { of: bed.thread, task: "contract" };
    talkCall(bed, {
      ...place,
      tool: "talk-say",
      text: "Where do labels go?",
      toAsk: ["Label colour"],
    });
    bed.put({ kind: "message", by: "person", text: "On the front, in blue" });
    talkCall(bed, {
      ...place,
      tool: "talk-settle",
      key: "colour",
      area: "Labels",
      thing: "Label colour",
      text: "The labels are blue.",
      source: "The author's answer",
    });
    expect(() =>
      talkCall(bed, { ...place, tool: "talk-done", left: ["Label colour: settled missing"] }),
    ).toThrow("Label colour");
    talkCall(bed, { ...place, tool: "talk-done", left: ["Label colour: settled colour"] });
    expect(talksSoFar(bed.events, bed.thread ?? "", "contract").join("\n")).toContain(
      "Label colour: settled colour",
    );
  });
});
