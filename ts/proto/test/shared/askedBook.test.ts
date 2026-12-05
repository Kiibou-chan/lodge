import { describe, expect, test } from "bun:test";
import type { Listed, PlanRead } from "../../shared/planCalls.ts";
import { talkOf } from "../../shared/talk.ts";
import { listedCall } from "./fixtures.ts";

const of = "shelf";
const place = { of, task: "contract" } as const;
const ask = (text = "Which colour?"): PlanRead => ({
  ...place,
  tool: "talk-ask",
  key: "colour",
  area: "Labels",
  text,
  would: "Blue labels",
});
const hers = (): PlanRead => ({ ...place, tool: "talk-answer", key: "colour", text: "Green" });
const settle: PlanRead = {
  ...place,
  tool: "talk-settle",
  key: "green",
  area: "Labels",
  thing: "Colour",
  text: "Green.",
  source: "Green",
  answers: "colour",
};

function events(...calls: readonly (readonly [PlanRead, Listed["by"]?])[]) {
  return calls.map(([call, by], index) => listedCall(`e${index}`, call, by ?? "session"));
}
const asked = (list: readonly Listed[], task: "contract" | "plan" = "contract") =>
  talkOf(list, of, task).asked;

describe("the standing of a question", () => {
  test("her answer closes it", () => {
    const list = events([ask()], [hers(), "person"]);
    expect(asked(list)[0]).toMatchObject({ reply: { text: "Green" }, answered: false });
  });
  test("a settled answer closes it", () => {
    expect(asked(events([ask()], [settle]))[0]?.answered).toBe(true);
  });
  test("asking a key again starts it afresh", () => {
    const list = events([ask()], [hers(), "person"], [settle], [ask("Which tone?")]);
    expect(asked(list)).toHaveLength(1);
    expect(asked(list)[0]).toMatchObject({ text: "Which tone?", reply: null, answered: false });
  });
  test("a question asked again moves to the end", () => {
    const other: PlanRead = {
      ...place,
      tool: "talk-ask",
      key: "size",
      area: "Labels",
      text: "Which size?",
      would: "Small.",
    };
    const list = events([ask()], [other], [ask("Which tone?")]);
    expect(asked(list).map((each) => each.key)).toEqual(["size", "colour"]);
  });
  test("taking it back clears her answer", () => {
    const back: PlanRead = { ...place, tool: "talk-withdraw", keys: ["colour"] };
    const list = events([ask()], [hers(), "person"], [back], [ask()]);
    expect(asked(list)[0]?.reply).toBeNull();
  });
  test("a new round of the part clears her answer", () => {
    const again: PlanRead = { tool: "part-again", part: of, text: "Add bulbs." };
    const list = events([ask()], [hers(), "person"], [again], [ask()]);
    expect(asked(list)[0]?.reply).toBeNull();
  });
  test("her answer stays with a question of an earlier talk after a later one starts", () => {
    const later: PlanRead = {
      of,
      task: "plan",
      tool: "talk-ask",
      key: "colour",
      area: "Rows",
      text: "Rows?",
      would: "None.",
    };
    const list = events([ask()], [later], [hers(), "person"]);
    expect(asked(list, "contract")[0]?.reply).toMatchObject({ text: "Green" });
    expect(asked(list, "plan")[0]?.reply).toBeNull();
  });
  test("her answer to a question of another plan does not count", () => {
    const other = { ...hers(), of: "bed" };
    expect(asked(events([ask()], [other, "person"]))[0]?.reply).toBeNull();
  });
});
