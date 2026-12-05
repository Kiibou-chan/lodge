import { describe, expect, test } from "bun:test";
import { BUILDER_TOOLS } from "../../server/builds/tools.ts";
import { SESSION_TOOLS } from "../../server/chats/toolList.ts";
import { parseType } from "../../shared/shapeTerms.ts";

const tool = (name: string) => {
  const found = SESSION_TOOLS.find((each) => each.name === name);
  if (found === undefined) throw new Error(`no tool ${name}`);
  return found;
};

describe("the texts of the session's tools", () => {
  test("propose says what each operation takes and where a project's name goes", () => {
    const propose = tool("propose");
    const operations = (propose.inputSchema.properties["operation"] as { enum: string[] }).enum;
    for (const operation of operations) expect(propose.description).toContain(`\`${operation}\``);
    expect(propose.description).toContain("project-rename");
    expect(propose.description).toContain("suggest-name");
  });

  test("no description calls a piece of a plan a row or an approval a go", () => {
    for (const each of SESSION_TOOLS) {
      const texts = JSON.stringify([each.description, each.inputSchema]);
      expect(texts).not.toMatch(/\brows?\b/u);
      expect(texts).not.toMatch(/\bgo\b/u);
    }
  });

  test("no tool or parameter description is a sentence of more than 25 words", () => {
    for (const each of [...SESSION_TOOLS, ...BUILDER_TOOLS]) {
      const described = Object.values(each.inputSchema.properties).map(
        (property) => (property["description"] as string | undefined) ?? "",
      );
      for (const text of [each.description, ...described])
        for (const sentence of text.split(/(?<=[.:;])\s+/u))
          expect(sentence.split(/\s+/u).length).toBeLessThanOrEqual(25);
    }
  });

  test("every property of the shape tool that lists values says what the values mean", () => {
    const missing: string[] = [];
    const walk = (path: string, node: unknown) => {
      if (typeof node !== "object" || node === null) return;
      const found = node as Record<string, unknown>;
      if (Array.isArray(found["enum"]) && typeof found["description"] !== "string")
        missing.push(path);
      for (const [key, value] of Object.entries(found)) walk(`${path}.${key}`, value);
    };
    walk("shape", tool("shape").inputSchema);
    expect(missing).toEqual([]);
  });

  test("a refusal of a type lists the types in sentences of at most 25 words", () => {
    const parsed = parseType("seeds!");
    const refused = "refused" in parsed ? parsed.refused : "";
    expect(refused).not.toBe("");
    for (const sentence of refused.split(/(?<=[.:;])\s+/u))
      expect(sentence.split(/\s+/u).length).toBeLessThanOrEqual(25);
  });
});
