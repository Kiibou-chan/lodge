import { describe, expect, test } from "bun:test";
import { checkAt } from "../../server/builds/checks/checkpoint.ts";
import { checkpoint } from "./fixtures.ts";

describe("checkpoint rounds", () => {
  test("reuses the finding ID when it still stands after the builder answers", async () => {
    const context = checkpoint("", []);
    const next = {
      ...context,
      point: { ...context.point, round: 2 },
      before: [
        {
          check: "tests-run" as const,
          found: {
            id: "f1",
            text: "Lodge knows no command that runs the tests. Name it with tests-with.",
          },
          answer: "The command is being prepared.",
        },
      ],
    };
    const result = await checkAt(
      next,
      null,
      () => "f2",
      () => "off",
    );
    expect(result.checks.find((entry) => entry.check === "tests-run")?.found).toMatchObject([
      { id: "f1" },
    ]);
    expect(result.text).toContain("still stand and wait for the author");
  });
});
