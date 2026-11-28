import { expect, test } from "bun:test";
import { ActKind, DEFAULT_ACT_RULES, END_STEP, FIXED_HOLD, ruleFor } from "#core";

test("absent_or_stored_at_once_never_means_at_once_for_fixed_hold", () => {
  for (const kind of FIXED_HOLD) {
    expect(ruleFor({}, kind)).toBe("hold");
    expect(ruleFor({ [kind]: "at-once" }, kind)).toBe("hold");
  }
  expect([...FIXED_HOLD].sort()).toEqual(["rules-change", "start-rules-change", "workflow-change"]);
});
test("every_other_kind_reads_the_stored_rule_else_at_once", () => {
  const others = Object.values(ActKind).filter((kind) => !FIXED_HOLD.has(kind));
  expect(others).toHaveLength(6);
  for (const kind of others) {
    expect(DEFAULT_ACT_RULES[kind]).toBe("at-once");
    expect(ruleFor({}, kind)).toBe("at-once");
    expect(ruleFor({ [kind]: "hold" }, kind)).toBe("hold");
  }
  for (const kind of FIXED_HOLD) expect(DEFAULT_ACT_RULES[kind]).toBe("hold");
});
test("the_end_step_is_the_done_state", () => {
  expect(END_STEP).toBe("done");
});
