import { describe, expect, test } from "bun:test";
import { goConfirmAct } from "../../server/chats/goConfirm.ts";
import { gardenPlan } from "../shared/garden.ts";

const OP = "chat-go-confirm";
function sessionPlan() {
  const made = gardenPlan();
  for (const event of made.log.events)
    if (event.kind === "call" && event.tool === "answer") (event as { by: string }).by = "session";
  const proposals = made.log.events.filter(
    (event) => event.kind === "call" && event.tool === "propose",
  );
  return { ...made, contract: proposals[0]?.id ?? "", steps: proposals[1]?.id ?? "" };
}
const confirmed = (log: ReturnType<typeof sessionPlan>["log"]) =>
  log.events.filter((event) => event.kind === "call" && event.tool === "go-confirm");

describe("confirming a go the session gave", async () => {
  test("is recorded as the person's, and changes nothing else", async () => {
    const { log, contract } = sessionPlan();
    const before = log.events.length;
    await goConfirmAct(log, OP, { project: "garden", proposal: contract });
    expect(confirmed(log)).toMatchObject([{ by: "person", proposal: contract }]);
    expect(log.events.length).toBe(before + 1);
  });

  test("the rows' go is confirmed the same way", async () => {
    const { log, steps } = sessionPlan();
    await goConfirmAct(log, OP, { project: "garden", proposal: steps });
    expect(confirmed(log)).toHaveLength(1);
  });

  test("a second confirmation of the same go adds nothing", async () => {
    const { log, contract } = sessionPlan();
    await goConfirmAct(log, OP, { project: "garden", proposal: contract });
    const before = log.events.length;
    await goConfirmAct(log, OP, { project: "garden", proposal: contract });
    expect(confirmed(log)).toHaveLength(1);
    expect(log.events.length).toBe(before);
  });

  test("is refused for a go she gave herself", async () => {
    const own = gardenPlan();
    const id = own.log.events.find((e) => e.kind === "call" && e.tool === "propose")?.id ?? "";
    await expect(goConfirmAct(own.log, OP, { project: "garden", proposal: id })).rejects.toThrow(
      "did not approve this one",
    );
  });

  test("is refused for a proposal that is not the stage's current revision", async () => {
    const { log, part, contract } = sessionPlan();
    log.put({
      kind: "call",
      by: "session",
      tool: "contract",
      of: part,
      lines: [{ text: "Sort and label.", from: [] }],
    });
    await expect(goConfirmAct(log, OP, { project: "garden", proposal: contract })).rejects.toThrow(
      "Reload the page and confirm the current version.",
    );
    expect(confirmed(log)).toHaveLength(0);
  });

  test("is refused for an unknown proposal, and passes any other operation by", async () => {
    const { log } = sessionPlan();
    await expect(goConfirmAct(log, OP, { project: "garden", proposal: "nothing" })).rejects.toThrow(
      "This proposal is not in the chat.",
    );
    expect(goConfirmAct(log, "chat-say", { project: "garden" })).toBeUndefined();
  });
});
