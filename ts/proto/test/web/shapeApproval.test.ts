import { expect, test } from "bun:test";
import { planningOf } from "../../shared/plans.ts";
import type { ChatView, Proposed } from "../../web/screens/chat/view.ts";
import { shapeProposal } from "../../web/screens/shape/approval.ts";
import { gardenPlan } from "../shared/garden.ts";

const chatOf = (log: ReturnType<typeof gardenPlan>["log"], items: readonly Proposed[]) =>
  ({ planning: planningOf(log.events), items }) as unknown as ChatView;
const asked = (id: string): Proposed => ({ kind: "action", id, state: "asks" }) as Proposed;

test("the shape waits for her approval where its proposal asks, and for nothing else", () => {
  const { log, part } = gardenPlan("shape");
  expect(shapeProposal(chatOf(log, []), part)).toBeNull();
  const id = log.put({
    kind: "call",
    by: "session",
    tool: "propose",
    operation: "shape",
    title: "The shape",
    value: part,
    text: "Ready.",
  }).id;
  const found = shapeProposal(chatOf(log, [asked(id)]), part);
  expect(found?.id).toBe(id);
});

test("a contract that waits is not the shape", () => {
  const { log, part } = gardenPlan();
  const id = log.put({
    kind: "call",
    by: "session",
    tool: "propose",
    operation: "contract",
    title: "The contract",
    value: part,
    text: "Ready.",
  }).id;
  expect(shapeProposal(chatOf(log, [asked(id)]), part)).toBeNull();
});
