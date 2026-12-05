import { expect, test } from "bun:test";
import type { PlanRead } from "../../shared/planCalls.ts";
import { plansOf } from "../../shared/plans.ts";
import { shapeGraph } from "../../shared/shapeMap.ts";
import { mapBoxes } from "../../web/screens/shape/map/mapBoxes.ts";
import { listedCall } from "./fixtures.ts";

const LONG = "src/features/seed-shelf/labels/print-labels-for-packets.test.ts";

test("a file box is as wide as its path, so that the path is not cut", () => {
  const calls: readonly (readonly [string, PlanRead])[] = [
    ["shelf", { tool: "part", name: "Seed shelf", text: "Keep seeds." }],
    ["c1", { tool: "part-plan", part: "shelf", task: "shelf-task" }],
    [
      "c2",
      {
        tool: "shape",
        of: "shelf",
        files: [
          { path: LONG, state: "new", things: [{ name: "printLabels", text: "Print." }] },
          { path: "src/a.ts", state: "new", things: [{ name: "a", text: "A." }] },
        ],
      },
    ],
  ];
  const plans = plansOf(calls.map(([id, call]) => listedCall(id, call)));
  const plan = plans[0];
  if (!plan) throw new Error("The shelf plan is missing.");
  const { boxes } = mapBoxes(shapeGraph(plan, plans), new Set());
  const widths = new Map(boxes.map((box) => [box.id, box.width]));
  expect(widths.get(`file:${LONG}`) ?? 0).toBeGreaterThanOrEqual(LONG.length * 7);
  expect(widths.get("file:src/a.ts")).toBe(150);
});
