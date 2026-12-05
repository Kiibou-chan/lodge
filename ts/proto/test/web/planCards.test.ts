import { describe, expect, test } from "bun:test";
import { planningOf } from "../../shared/plans.ts";
import { cardsOf } from "../../web/screens/planpage/cards.ts";
import { gardenPlan } from "../shared/garden.ts";

const OF = (made: ReturnType<typeof gardenPlan>) => {
  const planning = planningOf(made.log.events);
  const plan = planning.plans.find((each) => each.of === made.part);
  if (!plan) throw new Error("no plan");
  return { planning, plan, events: made.log.events };
};
const bySession = (made: ReturnType<typeof gardenPlan>) => {
  for (const event of made.log.events)
    if (event.kind === "call" && event.tool === "answer") (event as { by: string }).by = "session";
};

describe("the stage cards of a plan's page", () => {
  test("are the contract, the steps, and the shape of the code, in that order", () => {
    const { planning, plan, events } = OF(gardenPlan());
    const cards = cardsOf(planning, plan, events);
    expect(cards.map((card) => [card.number, card.name])).toEqual([
      [1, "Contract"],
      [2, "Steps"],
      [3, "Shape of the code"],
    ]);
  });

  test("say what each holds as one number with a word", () => {
    const { planning, plan, events } = OF(gardenPlan());
    const [contract, steps] = cardsOf(planning, plan, events);
    expect(contract?.figure).toBe("1 line");
    expect(steps?.figure).toBe("2 steps, 0 built");
    expect(steps?.marks).toEqual(["open", "open"]);
  });

  test("count every name of the shape's files, not its entries", () => {
    const made = gardenPlan();
    made.log.put({
      kind: "call",
      by: "session",
      tool: "shape",
      of: made.part,
      files: [
        {
          path: "src/a.ts",
          state: "new",
          things: [
            { name: "one", kind: "function", text: "One." },
            { name: "Two", kind: "data", text: "Two." },
          ],
        },
        {
          path: "src/b.ts",
          state: "new",
          things: [{ name: "three", kind: "function", text: "Three." }],
        },
      ],
      entries: [{ name: "Go", how: "click", uses: ["one"], lines: [1] }],
    });
    const { planning, plan, events } = OF(made);
    expect(cardsOf(planning, plan, events)[2]?.figure).toBe("3 names");
  });

  test("a go of her own reads as approved by her", () => {
    const { planning, plan, events } = OF(gardenPlan());
    for (const card of cardsOf(planning, plan, events)) expect(card.state).toBe("you");
    expect(cardsOf(planning, plan, events)[0]?.words).toBe("Approved by you");
  });

  test("a go of the session reads as approved by the session until she confirms it", () => {
    const made = gardenPlan();
    bySession(made);
    const { planning, plan, events } = OF(made);
    const [contract] = cardsOf(planning, plan, events);
    expect(contract).toMatchObject({ state: "session", words: "Approved by the session" });
    expect(contract?.go?.confirmed).toBe(false);
    made.log.put({
      kind: "call",
      by: "person",
      tool: "go-confirm",
      proposal: contract?.go?.proposal ?? "",
    });
    const again = OF(made);
    expect(cardsOf(again.planning, again.plan, again.events)[0]).toMatchObject({
      state: "confirmed",
      words: "Approved by the session, confirmed by you",
    });
  });

  test("a stage without a go that nobody works on is not started", () => {
    const { planning, plan, events } = OF(gardenPlan("shape"));
    const shape = cardsOf(planning, plan, events)[2];
    expect(["todo", "talk", "waits"]).toContain(shape?.state ?? "");
    expect(shape?.state).not.toBe("you");
  });

  test("a proposal that waits reads as waiting for her answer", () => {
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
    const { planning, plan, events } = OF(made);
    expect(cardsOf(planning, plan, events)[2]).toMatchObject({
      state: "waits",
      words: "Waits for your answer",
    });
  });
});
