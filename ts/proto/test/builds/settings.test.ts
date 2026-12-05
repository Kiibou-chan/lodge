import { describe, expect, test } from "bun:test";
import { checkSettings } from "../../server/builds/checks/settings.ts";
import { project } from "./fixtures.ts";

describe("checkpoint settings", () => {
  test("uses each project's timing and the defaults for unset checks", () => {
    const checks = checkSettings({
      settingOf: (key, place) => ({
        value: key === "check.agreed.when" && place.project === project ? "off" : null,
      }),
      areasOf: () => [],
    });
    expect(checks.timingOf(project, "agreed")).toBe("off");
    expect(checks.timingOf("garden-plan", "agreed")).toBe("step");
    expect(checks.timingOf(project, "tests-judged")).toBe("tests");
  });
});
