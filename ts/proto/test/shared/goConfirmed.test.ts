import { describe, expect, test } from "bun:test";
import { sessionGo } from "../../shared/goConfirmed.ts";
import { planningOf } from "../../shared/plans.ts";
import { gardenPlan } from "./garden.ts";

// A garden plan whose contract, steps, and shape all had the session's go.
function sessionPlan() {
  const { log, part } = gardenPlan();
  for (const event of log.events)
    if (event.kind === "call" && event.tool === "answer") (event as { by: string }).by = "session";
  return { log, part };
}
const goOf = (log: ReturnType<typeof sessionPlan>["log"], part: string, level: "contract") =>
  sessionGo(log.events, planningOf(log.events), part, level);

describe("the author's confirmation of a go the session gave", () => {
  test("a go of the session is found, not yet confirmed", () => {
    const { log, part } = sessionPlan();
    expect(goOf(log, part, "contract")).toMatchObject({ confirmed: false });
  });

  test("a go of the author is not one to confirm", () => {
    const { log, part } = gardenPlan();
    expect(goOf(log, part, "contract")).toBeNull();
  });

  test("her confirmation of the standing go reads as confirmed", () => {
    const { log, part } = sessionPlan();
    const go = goOf(log, part, "contract");
    log.put({ kind: "call", by: "person", tool: "go-confirm", proposal: go?.proposal ?? "" });
    expect(goOf(log, part, "contract")).toMatchObject({ confirmed: true });
  });

  test("a new revision needs a new confirmation", () => {
    const { log, part } = sessionPlan();
    const go = goOf(log, part, "contract");
    log.put({ kind: "call", by: "person", tool: "go-confirm", proposal: go?.proposal ?? "" });
    log.put({
      kind: "call",
      by: "session",
      tool: "contract",
      of: part,
      lines: [{ text: "Sort and label seeds.", from: [] }],
    });
    expect(goOf(log, part, "contract")).toBeNull();
    const again = log.put({
      kind: "call",
      by: "session",
      tool: "propose",
      operation: "contract",
      title: "The contract",
      value: part,
      text: "Ready.",
    }).id;
    log.put({
      kind: "call",
      by: "session",
      tool: "answer",
      proposal: again,
      accept: true,
      made: null,
    });
    expect(goOf(log, part, "contract")).toMatchObject({ proposal: again, confirmed: false });
  });
});
