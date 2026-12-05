import { describe, expect, test } from "bun:test";
import { happenedSince, wakes } from "../../shared/buildWake.ts";
import { gardenPlan } from "./garden.ts";

const session = { kind: "call", by: "session" } as const;
const person = { kind: "call", by: "person" } as const;

describe("what wakes the coordinator", () => {
  test("nothing happened where no builder of the plan ended", () => {
    const { log, sort } = gardenPlan();
    log.put({ ...session, tool: "build", step: sort });
    const happened = happenedSince(log.events, new Map([[sort, "Sort seeds"]]), 0);
    expect(happened).toEqual([]);
    expect(wakes(happened)).toBe(false);
  });

  test("a builder that ends wakes it with what it reported", () => {
    const { log, sort } = gardenPlan();
    const since = log.events.length;
    log.put({ ...session, tool: "build", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: sort,
      outcome: "asks",
      text: "Which tray?",
      files: [],
    });
    const happened = happenedSince(log.events, new Map([[sort, "Sort seeds"]]), since);
    expect(happened).toEqual([
      { step: sort, name: "Sort seeds", what: "asks", text: "Which tray?" },
    ]);
    expect(wakes(happened)).toBe(true);
  });

  test("a stop by her wakes it, and her look or her sending back is only told", () => {
    const { log, sort } = gardenPlan();
    const names = new Map([[sort, "Sort seeds"]]);
    const since = log.events.length;
    log.put({ ...person, tool: "step-ok", step: sort });
    const told = happenedSince(log.events, names, since);
    expect(told).toEqual([{ step: sort, name: "Sort seeds", what: "accepted" }]);
    expect(wakes(told)).toBe(false);
    log.put({ ...person, tool: "build-stop", step: sort });
    expect(wakes(happenedSince(log.events, names, since))).toBe(true);
  });

  test("its own calls on a step and the steps of other plans are not told", () => {
    const { log, sort } = gardenPlan();
    const since = log.events.length;
    log.put({ ...session, tool: "build-back", step: sort, text: "The top tray." });
    log.put({ ...session, tool: "step-ok", step: sort });
    log.put({
      ...session,
      tool: "built",
      step: "elsewhere",
      outcome: "built",
      text: "Done.",
      files: [],
    });
    expect(happenedSince(log.events, new Map([[sort, "Sort seeds"]]), since)).toEqual([]);
  });
});
