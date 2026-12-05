import { describe, expect, test } from "bun:test";
import { planningOf } from "../../shared/plans.ts";
import { bannerOf } from "../../web/screens/planpage/banner.ts";
import { cardsOf } from "../../web/screens/planpage/cards.ts";
import { decisionsTally, talksTally } from "../../web/screens/planpage/tally.ts";
import { gardenPlan } from "../shared/garden.ts";

const read = (made: ReturnType<typeof gardenPlan>) => {
  const planning = planningOf(made.log.events);
  const plan = planning.plans.find((each) => each.of === made.part);
  if (!plan) throw new Error("no plan");
  return { planning, plan, events: made.log.events };
};
const lines = (made: ReturnType<typeof gardenPlan>) => {
  const { planning, plan, events } = read(made);
  return bannerOf(cardsOf(planning, plan, events));
};

describe("the banner of a plan's page", () => {
  test("has no line where nothing waits", () => {
    expect(lines(gardenPlan())).toEqual([]);
  });

  test("has a line for each stage the session approved that she has not confirmed", () => {
    const made = gardenPlan();
    for (const event of made.log.events)
      if (event.kind === "call" && event.tool === "answer")
        (event as { by: string }).by = "session";
    const all = lines(made);
    expect(all.map((line) => [line.kind, line.step])).toEqual([
      ["confirm", "contract"],
      ["confirm", "plan"],
      ["confirm", "shape"],
    ]);
    expect(all[0]?.text).toBe("The session approved the contract.");
    made.log.put({
      kind: "call",
      by: "person",
      tool: "go-confirm",
      proposal: all[0]?.proposal ?? "",
    });
    expect(lines(made).map((line) => line.step)).toEqual(["plan", "shape"]);
  });

  test("has a line for a proposal that waits for her answer, before the others", () => {
    const made = gardenPlan("shape");
    made.log.put({
      kind: "call",
      by: "session",
      tool: "propose",
      operation: "shape",
      title: "The shape",
      value: made.part,
      text: "Ready.",
    });
    expect(lines(made)).toMatchObject([
      { kind: "answer", step: "shape", text: "The shape of the code waits for your answer." },
    ]);
  });
});

describe("the small cards of a plan's page", () => {
  test("count the talks done and assumed, and the decisions decided and open", () => {
    const { planning, events } = read(gardenPlan());
    expect(talksTally(events, planning, planning.plans[0]?.of ?? "")).toEqual({
      done: 0,
      assumed: 0,
      current: null,
    });
    expect(decisionsTally(planning, planning.plans[0]?.of ?? "", [], events)).toEqual({
      decided: 0,
      open: 0,
    });
  });

  test("count a decision of the session as decided", () => {
    const made = gardenPlan();
    made.log.put({
      kind: "call",
      by: "session",
      tool: "decide",
      of: made.part,
      level: "contract",
      text: "Sort by tray.",
      why: "Trays are what she has.",
    });
    const { planning, events } = read(made);
    expect(decisionsTally(planning, made.part, [], events).decided).toBe(1);
  });
});
