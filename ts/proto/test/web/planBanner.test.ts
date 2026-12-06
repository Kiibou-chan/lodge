import { describe, expect, test } from "bun:test";
import { planningOf } from "../../shared/plans.ts";
import type { ChatView, Proposed } from "../../web/screens/chat/view.ts";
import { answerable, bannerOf } from "../../web/screens/planpage/banner.ts";
import { cardsOf } from "../../web/screens/planpage/cards.ts";
import { decisionsTally, decisionsWords, talksTally } from "../../web/screens/planpage/tally.ts";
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
    expect(all[0]?.text).toBe("Contract approved by the session.");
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

describe("the proposal a line of the banner answers", () => {
  const proposal = (id: string, state: Proposed["state"]) =>
    ({ kind: "action", id, state }) as unknown as ChatView["items"][number];
  const line = {
    kind: "answer",
    step: "shape",
    proposal: "p-2",
    text: "The shape of the code waits for your answer.",
  } as const;

  test("is the one the line names, where the chat asks for it", () => {
    const items = [proposal("p-1", "asks"), proposal("p-2", "asks")];
    expect(answerable(items, line)?.id).toBe("p-2");
  });

  test("is missing where the chat does not hold it or does not ask for it yet", () => {
    expect(answerable([proposal("p-1", "asks")], line)).toBeNull();
    expect(answerable([proposal("p-2", "done")], line)).toBeNull();
    expect(answerable([], line)).toBeNull();
  });
});

describe("the small cards of a plan's page", () => {
  test("name what they count", () => {
    expect(decisionsWords({ decided: 3, open: 2 })).toBe("3 decisions, 2 open questions");
    expect(decisionsWords({ decided: 1, open: 1 })).toBe("1 decision, 1 open question");
  });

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
