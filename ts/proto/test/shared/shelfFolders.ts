import type { PlanRead } from "../../shared/planCalls.ts";
import { plansOf } from "../../shared/plans.ts";
import { shapeGraph } from "../../shared/shapeMap.ts";
import { listedCall } from "./fixtures.ts";

const thing = (name: string, uses: readonly string[] = []) => ({ name, text: `${name}.`, uses });
const file = (path: string, ...things: ReturnType<typeof thing>[]) => ({
  path,
  state: "new" as const,
  things,
});

// A made-up shelf: an entry file under the top folder, three files in `core`, one in `io`, and one
// in `lone` that nothing joins.
export function shelfGraph() {
  const calls: readonly (readonly [string, PlanRead])[] = [
    ["shelf", { tool: "part", name: "Seed shelf", text: "Keep seeds." }],
    ["c1", { tool: "part-plan", part: "shelf", task: "shelf-task" }],
    [
      "c2",
      {
        tool: "shape",
        of: "shelf",
        files: [
          file("src/index.ts", thing("main", ["load", "render", "parse"])),
          file("src/core/load.ts", thing("load", ["parse", "check"]), thing("loadAll", ["load"])),
          file("src/core/parse.ts", thing("parse")),
          file("src/core/check.ts", thing("check", ["parse"])),
          file("src/io/render.ts", thing("render", ["check"])),
          file("src/lone/orphan.ts", thing("orphan")),
        ],
      },
    ],
  ];
  const plans = plansOf(calls.map(([id, call]) => listedCall(id, call)));
  const plan = plans[0];
  if (!plan) throw new Error("The shelf plan is missing.");
  return shapeGraph(plan, plans);
}
