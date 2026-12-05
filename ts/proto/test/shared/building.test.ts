import { describe, expect, test } from "bun:test";
import {
  buildingOf,
  buildOf,
  buildThread,
  isBuildThread,
  listed,
  passedSteps,
} from "../../shared/building.ts";
import { planningOf } from "../../shared/plans.ts";
import { gardenPlan } from "./garden.ts";

describe("the build thread of a plan", () => {
  test("its key names the plan and cannot be the key of a planning thread", () => {
    expect(buildThread("p1")).toBe("build:p1");
    expect(buildOf("build:p1")).toBe("p1");
    expect(buildOf("p1")).toBeNull();
    expect(buildOf(null)).toBeNull();
    expect(isBuildThread("build:p1")).toBe(true);
    expect(isBuildThread("p1")).toBe(false);
  });

  test("there is none while the plan has no go on its rows", () => {
    const { log, part } = gardenPlan();
    const goes = log.events.flatMap((event, at) =>
      event.kind === "call" && event.tool === "answer" ? [at] : [],
    );
    const early = planningOf(log.events.slice(0, goes[1]));
    expect(buildingOf(early, part)).toBeNull();
  });

  test("it exists once the plan is finished, and the build has not started", () => {
    const { log, part, sort, label } = gardenPlan();
    const building = buildingOf(planningOf(log.events), part);
    expect(building).toMatchObject({
      of: part,
      thread: `build:${part}`,
      name: "Seed shelf",
      stage: "unbuilt",
    });
    expect(building?.steps.map((step) => [step.id, step.state])).toEqual([
      [sort, "ready"],
      [label, "waits"],
    ]);
  });

  test("a builder's question is the coordinator's until it passes it on, and the author's after", () => {
    const { log, part, sort } = gardenPlan();
    const session = { kind: "call", by: "session" } as const;
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    const held = buildingOf(planningOf(log.events), part, passedSteps(log.events));
    expect(held).toMatchObject({ stage: "building", waitsForYou: null });
    expect(held?.steps[0]).toMatchObject({ holder: "coordinator", asks: "Which tray?" });
    log.put({ ...session, tool: "build-pass", step: sort, text: "It changes the shelf." });
    const passed = buildingOf(planningOf(log.events), part, passedSteps(log.events));
    expect(passed).toMatchObject({ waitsForYou: "answer" });
    expect(passed?.steps[0]?.holder).toBe("you");
  });

  test("a new build or an answer closes a passed question", () => {
    const { log, sort } = gardenPlan();
    const session = { kind: "call", by: "session" } as const;
    log.put({ ...session, tool: "built", step: sort, outcome: "asks", text: "Which?", files: [] });
    log.put({ ...session, tool: "build-pass", step: sort, text: "Yours." });
    expect([...passedSteps(log.events)]).toEqual([sort]);
    log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
    expect([...passedSteps(log.events)]).toEqual([]);
  });
});

describe("what the author took back of a build", () => {
  test("a hidden pass leaves the question with the coordinator", () => {
    const { log, sort } = gardenPlan();
    const pass = log.put({
      kind: "call",
      by: "session",
      tool: "build-pass",
      step: sort,
      text: "x",
    });
    expect([...passedSteps(log.events)]).toEqual([sort]);
    log.put({
      kind: "call",
      by: "person",
      tool: "take-back",
      what: { kind: "rewind", thread: "build:x", from: "x" },
      plan: "build:x",
      text: "",
      also: [],
      events: [pass.id],
      keep: false,
      branches: [],
    } as never);
    expect([...passedSteps(log.events)]).toEqual([]);
  });
});

describe("what a step waits for", () => {
  test("names are listed with and, and an Oxford comma from three", () => {
    expect(listed(["A"])).toBe("A");
    expect(listed(["A", "B"])).toBe("A and B");
    expect(listed(["A", "B", "C"])).toBe("A, B, and C");
  });
});
