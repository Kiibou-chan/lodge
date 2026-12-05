import { expect, test } from "bun:test";
import { briefOf } from "../../server/builds/briefs.ts";
import { planningOf } from "../../shared/plans.ts";
import { gardenPlan } from "../shared/garden.ts";

const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;
const deps = {
  statement: async () => "",
  label: () => "Garden",
  pages: { brief: async () => [] },
};

test("the runs of a step say who sent it back and who found it right", () => {
  const { log, sort } = gardenPlan();
  log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
  log.put({ ...session, tool: "step-ok", step: sort, why: "The checks pass." });
  log.put({ ...person, tool: "build-back", step: sort, text: "Label it too." });
  const runs = planningOf(log.events)
    .plans.flatMap((plan) => plan.steps)
    .find((each) => each.id === sort)?.runs;
  expect(runs).toMatchObject([
    { kind: "back", by: "session" },
    { kind: "accepted", by: "session", why: "The checks pass." },
    { kind: "back", by: "person" },
  ]);
});

test("the brief says that the coordinator wrote what the coordinator sent back", async () => {
  const { log, sort } = gardenPlan();
  log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
  log.put({ ...person, tool: "build-back", step: sort, text: "Label it too." });
  const plans = planningOf(log.events).plans;
  const step = plans.flatMap((plan) => plan.steps).find((each) => each.id === sort);
  if (!step) throw new Error("no step");
  const brief = await briefOf(deps, "garden", plans, step);
  expect(brief).toContain("The coordinator wrote: The top tray.");
  expect(brief).toContain("The author wrote: Label it too.");
});
