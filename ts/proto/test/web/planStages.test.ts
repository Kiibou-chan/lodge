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

test("the strip says a go of the session is confirmed once she confirmed it", () => {
  const { log, part } = gardenPlan();
  for (const event of log.events)
    if (event.kind === "call" && event.tool === "answer") (event as { by: string }).by = "session";
  const planning = planningOf(log.events);
  const plan = planning.plans.find((each) => each.of === part);
  if (!plan) throw new Error("no plan");
  const line = () => stagesOf(planning, plan, false, log.events)[0]?.line;
  expect(line()).toBe("Approved by the session");
  const proposal = log.events.find((e) => e.kind === "call" && e.tool === "propose")?.id ?? "";
  log.put({ kind: "call", by: "person", tool: "go-confirm", proposal });
  expect(stagesOf(planningOf(log.events), plan, false, log.events)[0]?.line).toBe(
    "Approved by the session, confirmed by you",
  );
});
