import { expect, test } from "bun:test";
import { reachOf } from "../../../server/takeback/reach.ts";
import { buildThread } from "../../../shared/building.ts";
import { gardenPlan } from "../../shared/garden.ts";

test("taking back a plan concerns the chat of its build as well as its planning chat", async () => {
  const { log, part } = gardenPlan();
  const reach = await reachOf(log.events, { kind: "plan", of: part }, undefined);
  expect(reach.threads).toContain(part);
  expect(reach.threads).toContain(buildThread(part));
});
