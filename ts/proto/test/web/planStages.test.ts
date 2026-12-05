import { expect, test } from "bun:test";
import { planningOf } from "../../shared/plans.ts";
import { stagesOf } from "../../web/screens/planpage/stages.ts";
import { gardenPlan } from "../shared/garden.ts";

test("the strip ends with the build as one stage, which the plan page links to", () => {
  const { log, part } = gardenPlan();
  const planning = planningOf(log.events);
  const plan = planning.plans.find((each) => each.of === part);
  if (!plan) throw new Error("no plan");
  const stages = stagesOf(planning, plan, false);
  expect(stages.map((stage) => stage.name).slice(-2)).toEqual(["Shape of the code", "Build"]);
  expect(stages.at(-1)).toMatchObject({ name: "Build", build: true });
});

test("the stage of the steps is called Steps, as its page and chat are", () => {
  const { log, part } = gardenPlan();
  const planning = planningOf(log.events);
  const plan = planning.plans.find((each) => each.of === part);
  if (!plan) throw new Error("no plan");
  const stages = stagesOf(planning, plan, false);
  expect(stages.find((stage) => stage.step === "plan")?.name).toBe("Steps");
  expect(stages.map((stage) => stage.name)).not.toContain("Plan");
});
