import { describe, expect, test } from "bun:test";
import { timingFallback, timingKey } from "../../shared/checkTiming.ts";

describe("default check timing", () => {
  test("test judgement runs at the tests checkpoint and other reviews at the step", () => {
    expect(timingFallback(timingKey("tests-judged"))).toBe("tests");
    expect(timingFallback(timingKey("agreed"))).toBe("step");
    expect(timingFallback(timingKey("earlier-work"))).toBe("step");
    expect(timingFallback(timingKey("rules-choices"))).toBe("step");
    expect(timingFallback("check.unknown.when")).toBeNull();
  });
});
