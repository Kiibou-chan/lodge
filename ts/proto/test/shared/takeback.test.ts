import { describe, expect, test } from "bun:test";
import type { PlanRead } from "../../shared/planCalls.ts";
import { takenBackIn, visible } from "../../shared/takeback.ts";
import { listedCall } from "./fixtures.ts";

describe("taking back planning events", () => {
  test("bringing back a kept run restores only its own events", () => {
    const event = (id: string, call: PlanRead) => listedCall(id, call, "person");
    const first = event("list", { tool: "part", name: "List seeds", text: "List seeds." });
    const second = event("sort", { tool: "part", name: "Sort seeds", text: "Sort seeds." });
    const rewind = (run: string, id: string) =>
      event(run, {
        tool: "take-back",
        what: { kind: "plan", of: id },
        plan: id,
        text: "Plan the seeds again.",
        also: [],
        events: [id],
        keep: true,
        branches: [],
      });
    const events = [first, second, rewind("undo-list", "list"), rewind("undo-sort", "sort")];
    expect(takenBackIn(events).hidden).toEqual(new Set(["list", "sort"]));
    const restored = [...events, event("restore", { tool: "bring-back", run: "undo-list" })];
    expect(visible(restored)).toContain(first);
    expect(visible(restored)).not.toContain(second);
  });
});
