import { describe, expect, test } from "bun:test";
import { overturnChoice } from "../../web/screens/planpage/overturnChoice.ts";

describe("overturnChoice", () => {
  test("stages the dropped alternative for confirmation before overturning", () => {
    expect(overturnChoice("shelf-material", "Use pine")).toEqual({
      card: "shelf-material",
      alternative: "Use pine",
    });
  });
});
