import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../web/styles/planlaid.css", import.meta.url), "utf8");
const block = /@media \(hover: none\), \(max-width: 760px\) \{([^@]*?\n)\}\n/.exec(css)?.[1] ?? "";

describe("the buttons of a step card on touch screens and narrow windows", () => {
  test.each([".step-card .say-about", ".step-card .plan-follow"])(
    "%s is 40 pixels high",
    (rule) => {
      const body = new RegExp(`${rule.replaceAll(".", "\\.")}[^{]*\\{([^}]*)\\}`).exec(block)?.[1];
      expect(body).toMatch(/min-height: 40px/);
    },
  );
});
