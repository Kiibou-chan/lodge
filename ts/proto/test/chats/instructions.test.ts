import { describe, expect, test } from "bun:test";
import { instructionsFor } from "../../server/chats/runner.ts";
import { buildThread } from "../../shared/building.ts";

describe("the instructions of a turn by the kind of chat", () => {
  test("the build chat's coordinator reads its own text and neither the project's nor the plan's", async () => {
    const own = await instructionsFor(buildThread("p1"));
    expect(own).toContain("coordinator of a plan's build");
    expect(own).not.toContain("Planning a part");
    expect(own).not.toContain("This chat plans one part");
  });

  test("the project's chat and a plan's chat keep theirs", async () => {
    expect(await instructionsFor(null)).not.toContain("coordinator of a plan's build");
    expect(await instructionsFor("p1")).not.toContain("coordinator of a plan's build");
    expect((await instructionsFor("p1")).length).toBeGreaterThan(
      (await instructionsFor(null)).length,
    );
  });

  test("the coordinator's text says approve and never go", async () => {
    const own = await instructionsFor(buildThread("p1"));
    expect(own).toContain("approval");
    expect(own).not.toMatch(/\bthe go\b|\bher go\b|\bgo for\b/u);
  });
});
