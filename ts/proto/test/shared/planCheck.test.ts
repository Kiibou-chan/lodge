import { describe, expect, test } from "bun:test";
import type { PlanRead } from "../../shared/planCalls.ts";
import { planFindings } from "../../shared/planCheck.ts";
import { plansOf } from "../../shared/plans.ts";
import { listedCall } from "./fixtures.ts";

describe("plan checks", () => {
  test("findings distinguish uncovered rows, entry paths, names, and data", () => {
    const part = "shelf";
    const calls: readonly PlanRead[] = [
      { tool: "part", name: "Seed shelf", text: "Keep a list of seeds." },
      { tool: "part-plan", part, task: "shelf-task" },
      {
        tool: "contract",
        of: part,
        lines: [
          { text: "List seeds.", from: [] },
          { text: "List bulbs.", from: [] },
        ],
      },
      {
        tool: "step",
        part,
        name: "List seeds",
        text: "List the seeds.",
        shows: "Seeds appear.",
        lines: [{ line: 1 }],
      },
      {
        tool: "shape",
        of: part,
        files: [
          {
            path: "src/shelf.ts",
            state: "new",
            things: [
              { name: "listSeeds", kind: "function", text: "List the seeds." },
              { name: "Bulb", kind: "data", text: "A bulb on the shelf." },
            ],
          },
        ],
        entries: [{ name: "List seeds", how: "click", uses: ["listSeeds"], lines: [1] }],
      },
    ];
    const events = calls.map((call, index) => listedCall(index === 0 ? part : String(index), call));
    const plans = plansOf(events);
    const plan = plans[0];
    if (!plan) throw new Error("The shelf plan is missing.");
    expect(planFindings(plan, plans)).toEqual([
      { in: "rows", about: { kind: "line", line: 2 }, text: "No step works on this line." },
      {
        in: "shape",
        about: { kind: "line", line: 2 },
        text: "No path from an entry of the shape reaches a name for this line.",
      },
      {
        in: "shape",
        about: { kind: "name", path: "src/shelf.ts", name: "Bulb" },
        text: "No path from an entry of the shape reaches this name.",
      },
      {
        in: "shape",
        about: { kind: "name", path: "src/shelf.ts", name: "Bulb" },
        text: "Nothing takes, returns, or holds this data structure.",
      },
    ]);
  });
});
