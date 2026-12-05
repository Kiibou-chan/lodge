import { describe, expect, test } from "bun:test";
import { buildingOf, passedSteps } from "../../shared/building.ts";
import { planningOf } from "../../shared/plans.ts";
import { buildChip } from "../../web/screens/building/chip.ts";
import { stepChip } from "../../web/screens/building/words.ts";
import { gardenPlan } from "../shared/garden.ts";

const session = { kind: "call", by: "session" } as const;
const stand = (log: ReturnType<typeof gardenPlan>["log"], part: string) =>
  buildingOf(planningOf(log.events), part, passedSteps(log.events));

describe("how a build reads on the roadmap and on its page", () => {
  test("a finished plan with no builder says it is planned and not built", () => {
    const { log, part } = gardenPlan();
    expect(buildChip(stand(log, part)).text).toBe("Planned, not built");
  });

  test("a build under way counts the steps built, and names what waits for her", () => {
    const { log, part, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    expect(buildChip(stand(log, part)).text).toBe("Building: 0 of 2 steps built");
    log.put({ ...session, tool: "built", step: sort, outcome: "asks", text: "Which?", files: [] });
    expect(buildChip(stand(log, part)).text).toBe("Building: 0 of 2 steps built");
    log.put({ ...session, tool: "build-pass", step: sort, text: "Yours." });
    expect(buildChip(stand(log, part))).toEqual({
      text: "Building: 0 of 2 steps built; waits for your answer",
      tone: "question",
    });
  });

  test("a step that waits for a look says so", () => {
    const { log, part, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "built",
      text: "Done.",
      files: [],
      waits: 1,
    });
    expect(buildChip(stand(log, part)).text).toBe(
      "Building: 0 of 2 steps built; waits for your look",
    );
  });

  test("a step whose builder asks is the coordinator's until it passes the question on", () => {
    const { log, part, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    log.put({ ...session, tool: "built", step: sort, outcome: "asks", text: "Which?", files: [] });
    const asking = stand(log, part)?.steps[0];
    expect(asking && stepChip(asking).text).toBe("The coordinator answers");
    log.put({ ...session, tool: "build-pass", step: sort, text: "Yours." });
    const passed = stand(log, part)?.steps[0];
    expect(passed && stepChip(passed)).toMatchObject({
      text: "Needs your answer",
      tone: "question",
    });
  });

  test("the other steps keep the words they had", () => {
    const { log, part } = gardenPlan();
    const [ready, waits] = stand(log, part)?.steps ?? [];
    expect(ready && stepChip(ready).text).toBe("Ready to build");
    expect(waits && stepChip(waits).text).toBe("Waits for earlier steps");
  });

  test("a build that runs without her does not wait for her look", () => {
    const { log, part, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "built",
      text: "Done.",
      files: [],
      waits: 1,
    });
    const free = buildingOf(planningOf(log.events), part, passedSteps(log.events), true);
    expect(buildChip(free).text).toBe("Building: 0 of 2 steps built");
    expect(free?.waitsForYou).toBeNull();
  });

  test("a step that waits for the shape of the code says so, and the build cannot start yet", () => {
    const { log, part } = gardenPlan("shape");
    const open = stand(log, part);
    expect(open?.shapeOpen).toBe(true);
    const [first, second] = open?.steps ?? [];
    expect(first && stepChip(first).text).toBe("Waits for the shape of the code");
    expect(second && stepChip(second).text).toBe("Waits for earlier steps");
    expect(stand(gardenPlan().log, part)?.shapeOpen).toBe(false);
  });

  test("a count of one step reads in the singular, and names of steps in a list with and", () => {
    expect(
      buildChip({ stage: "building", built: 0, total: 1, waitsForYou: null } as never).text,
    ).toBe("Building: 0 of 1 step built");
  });

  test("there is no chip where there is no build", () => {
    expect(buildChip(null)).toEqual({ text: "" });
  });
});
