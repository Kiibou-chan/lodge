import { expect, test } from "bun:test";
import { type Plan, planningOf } from "../../shared/plans.ts";
import { planStepChip } from "../../web/screens/plan/stepWaits.ts";
import { gardenPlan } from "../shared/garden.ts";

function garden(skip?: "shape") {
  const { log, part, sort, label } = gardenPlan(skip);
  const { plans } = planningOf(log.events);
  const plan = plans.find((each) => each.of === part);
  const find = (id: string) => plan?.steps.find((step) => step.id === id);
  const first = find(sort);
  const second = find(label);
  if (!plan || !first || !second) throw new Error("no plan");
  return { plans, plan, first, second };
}

test("a step with nothing before it says it waits for the shape of the code", () => {
  const { plans, first } = garden("shape");
  expect(first.state).toBe("waits");
  expect(planStepChip(plans, first).text).toBe("Waits for the shape of the code");
});

test("a step waits for earlier steps where one of them is not built", () => {
  const { plans, second } = garden("shape");
  expect(planStepChip(plans, second).text).toBe("Waits for earlier steps");
});

test("a step of a plan that waits for approval says it is proposed", () => {
  const { plans, plan, first } = garden("shape");
  const waiting: Plan = {
    ...plan,
    state: "proposed",
    contract: { ...plan.contract, state: "proposed" },
  };
  const among = plans.map((each) => (each.of === plan.of ? waiting : each));
  expect(planStepChip(among, first)).toEqual({ text: "Proposed", tone: "start" });
});

test("a step whose builder asks says who answers, where the passed questions are known", () => {
  const { log, part, sort } = gardenPlan();
  log.put({ kind: "call", by: "session", tool: "build", step: sort });
  log.put({
    kind: "call",
    by: "session",
    tool: "built",
    step: sort,
    outcome: "asks",
    text: "Which tray?",
    files: [],
  });
  const { plans } = planningOf(log.events);
  const asking = plans.find((each) => each.of === part)?.steps.find((step) => step.id === sort);
  if (!asking) throw new Error("no step");
  expect(planStepChip(plans, asking).text).toBe("The builder asks");
  expect(planStepChip(plans, asking, new Set()).text).toBe("The coordinator answers");
  expect(planStepChip(plans, asking, new Set([sort])).text).toBe("Needs your answer");
});

test("a step that nothing holds back keeps the words of its state", () => {
  const { plans, first } = garden();
  expect(first.state).toBe("ready");
  expect(planStepChip(plans, first).text).toBe("Ready to build");
});
