import { describe, expect, test } from "bun:test";
import { instructionsFor } from "../../server/chats/runner.ts";
import { toolsForTurn } from "../../server/chats/turnCredential.ts";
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

  test("every tool of the build chat is named with the fields it needs", async () => {
    const own = await instructionsFor(buildThread("p1"));
    const bullets = own.split(/\n(?=- `)/u);
    const tools = toolsForTurn(buildThread("p1"), true, false);
    for (const tool of tools.filter(
      (each) => each.name.startsWith("build-") || each.name === "talk-ask",
    )) {
      const bullet = bullets.find((each) => each.startsWith(`- \`${tool.name}\``));
      expect(bullet, tool.name).toBeDefined();
      const schema = tool.inputSchema as { required?: readonly string[] };
      for (const field of schema.required ?? [])
        expect(bullet, `${tool.name} ${field}`).toContain(`\`${field}\``);
    }
  });

  test("it names no build tool that the chat does not have", async () => {
    const own = await instructionsFor(buildThread("p1"));
    const have = new Set(toolsForTurn(buildThread("p1"), true, false).map((tool) => tool.name));
    for (const [, name] of own.matchAll(/`(build-[a-z]+)`/gu))
      expect(have.has(name ?? "")).toBe(true);
  });

  test("the coordinator's text says approve and never go, and no where for if", async () => {
    const own = await instructionsFor(buildThread("p1"));
    expect(own).toContain("approval");
    expect(own).not.toMatch(/\bthe go\b|\bher go\b|\bgo for\b/u);
    expect(own).not.toMatch(/\bWhere (it|a|the|nothing)\b/u);
  });
});
