import { expect, test } from "bun:test";
import { buildingOf } from "../../shared/building.ts";
import { planningOf } from "../../shared/plans.ts";
import { mergesOf, startShown } from "../../web/screens/building/headWords.ts";
import { gardenPlan } from "../shared/garden.ts";

test("Start building shows only before the coordinator's first turn", () => {
  expect(startShown("unbuilt", false)).toBe(true);
  expect(startShown("unbuilt", true)).toBe(false);
  expect(startShown("building", false)).toBe(false);
});

test("the merges of a build are those of the parts its steps are in", () => {
  const { log, part } = gardenPlan();
  const building = buildingOf(planningOf(log.events), part);
  if (!building) throw new Error("no building");
  const stopped = { part, outcome: "conflict" as const, text: "Conflict.", files: [], agent: null };
  const other = { ...stopped, part: "elsewhere" };
  expect(mergesOf([stopped, other], building)).toEqual([stopped]);
});
