import { describe, expect, test } from "bun:test";
import { planCall } from "../../server/chats/planning.ts";
import { approveContract, garden, row } from "./fixtures.ts";

describe("draft rows", () => {
  test("refuses to create a row that waits for its containing part to be built", () => {
    const { bed } = garden();
    approveContract(bed);
    const count = bed.events.length;
    expect(() =>
      planCall(bed, {
        tool: "step",
        of: bed.thread,
        name: "Label packets",
        text: "Print labels",
        shows: "Packets carry labels",
        needs: [{ on: bed.thread, of: "built" }],
      }),
    ).toThrow("ring");
    expect(bed.events).toHaveLength(count);
  });

  test("records a valid dependency when creating a row under an accepted contract", () => {
    const { bed, shelf } = garden();
    approveContract(bed);
    const needs = [{ on: shelf.thread, of: "contract" }];
    expect(
      planCall(bed, {
        tool: "step",
        of: bed.thread,
        name: "Label packets",
        text: "Print labels",
        shows: "Packets carry labels",
        needs,
      }),
    ).toEqual({ step: bed.events.at(-1)?.id });
    expect(bed.events.at(-1)).toMatchObject({ tool: "step", part: bed.thread, needs });
  });

  test("refuses to drop another plan's draft row", () => {
    const { bed, shelf } = garden();
    const step = row(shelf);
    expect(() => planCall(bed, { tool: "step-drop", step })).toThrow("in this chat");
  });

  test("refuses to edit another plan's draft row", () => {
    const { bed, shelf } = garden();
    const step = row(shelf);
    expect(() => planCall(bed, { tool: "step-edit", step, name: "Sort packets" })).toThrow(
      "in this chat",
    );
  });
});
