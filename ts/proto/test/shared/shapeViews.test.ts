import { describe, expect, test } from "bun:test";
import type { PlanRead } from "../../shared/planCalls.ts";
import { plansOf } from "../../shared/plans.ts";
import { viewsOf } from "../../shared/shapeData.ts";
import { shapeGraph } from "../../shared/shapeMap.ts";
import { listedCall } from "./fixtures.ts";

function views(things: readonly string[][], sub = false) {
  const calls: readonly (readonly [string, PlanRead])[] = [
    ["shelf", { tool: "part", name: "Seed shelf", text: "Keep seeds." }],
    ["c1", { tool: "part-plan", part: "shelf", task: "shelf-task" }],
    ...(sub
      ? ([
          [
            "s1",
            { tool: "step", part: "shelf", name: "Sort", text: "Sort.", shows: "", sub: true },
          ],
        ] as const)
      : []),
    [
      "c2",
      {
        tool: "shape",
        of: "shelf",
        files: [
          {
            path: "src/shelf.ts",
            state: "new",
            things: things.map(([name, ...uses]) => ({
              name: name ?? "",
              text: "A thing.",
              uses,
            })),
          },
        ],
      },
    ],
  ];
  const plans = plansOf(calls.map(([id, call]) => listedCall(id, call)));
  const plan = plans[0];
  if (!plan) throw new Error("The shelf plan is missing.");
  return viewsOf(shapeGraph(plan, plans), plan);
}

describe("the views of a shape", () => {
  test("a shape with files opens on its code, and has no map until names use each other", () => {
    expect(views([["listSeeds"]])).toEqual({ views: ["code"], first: "code" });
  });

  test("the map comes beside the code where the names use each other often enough", () => {
    expect(views([["a", "b", "c", "d"], ["b"], ["c"], ["d"]])).toEqual({
      views: ["code", "map"],
      first: "code",
    });
  });

  test("a plan of subparts has its subparts first", () => {
    expect(views([["listSeeds"]], true)).toEqual({
      views: ["subparts", "code"],
      first: "subparts",
    });
  });
});
