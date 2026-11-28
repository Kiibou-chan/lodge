import { expect, test } from "bun:test";
import { ALLOW_ALL, person, type StepStart } from "#app";
import { ROOT, task } from "./start-world.ts";

const START: StepStart = {
  project: "storage",
  actor: person("ada"),
  task: task(ROOT, null),
  step: "review",
  depth: 0,
  live: 0,
};

test("allow_all_refuses_no_step_start", async () => {
  expect(await ALLOW_ALL.beforeStart(START)).toEqual([]);
  expect(await ALLOW_ALL.started(START, "s-aaaaaa")).toBeUndefined();
});
