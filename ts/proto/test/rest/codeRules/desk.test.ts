import { describe, expect, test } from "bun:test";
import { temporary, withEnvironment } from "../fixture.ts";

describe("code rule desk", () => {
  test("applies a project switch over the global switch and refuses rules outside their scope", () =>
    temporary((cache) =>
      withEnvironment({ XDG_CACHE_HOME: cache }, async () => {
        const { codeRuleDesk } = await import("../../../server/codeRules/desk.ts");
        const desk = codeRuleDesk({ added: [], switched: {} }, async () => {});
        const rule = {
          kind: "architecture",
          text: "Keep seed labels beside their jars.",
          why: "The shelf is shared.",
        };
        await desk.answer("code-rule-add", rule);
        await desk.answer("code-rule-switch", { id: "own-1", on: false });
        await desk.answer("code-rule-switch", { id: "own-1", project: "garden", on: true });
        expect(desk.plannerText("garden")).toContain(rule.text);
        expect(desk.plannerText("greenhouse")).not.toContain(rule.text);

        await desk.answer("code-rule-add", { ...rule, project: "garden" });
        await expect(
          desk.answer("code-rule-switch", {
            project: "greenhouse",
            id: "own-2",
            on: false,
          }),
        ).rejects.toThrow("rule is no longer there");
      }),
    ));
});
